import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { applyEdits, vagueKey } from '../src/lib/edits.ts'
import { buildEmail } from '../src/lib/email.ts'
import { buildExport } from '../src/lib/export.ts'
import { render } from '../src/lib/mustache.ts'
import { buildPdfData, checkLayout } from '../src/lib/pdfData.ts'
import { CATEGORY_LABEL } from '../src/lib/vague.ts'
import { LAYOUT_FILE } from '../scripts/seed-layout.mjs'

const when = new Date('2026-12-20T10:00:00Z')
const span = (quote: string, start: number) => ({ quote, start, end: start + quote.length, score: 100 })

function vague(id: string, term: string, extra: Record<string, unknown> = {}) {
  return { id, term, category: 'look', spans: [span(term, 10)], question: `You wrote “${term}”. What does that mean?`, covered_by: null, ...extra }
}

const item = (label: string, extra: Record<string, unknown> = {}): any => ({
  field: label.toLowerCase(), field_label: label, label: 'missing', summary: null, evidence: [], ambiguity: null,
  question: `${label}?`, priority: 'important', settled_at: null, history: [], ...extra,
})

const analysis = (terms?: unknown[], items = [item('Budget')]): any => ({
  project_type: 'site', objective: 'A site.', template_id: 'general', template_name: 'General project',
  client_name: null, completeness: { settled: 0, total: items.length }, items, ...(terms ? { vague_terms: terms } : {}),
})

// --- dismissing ----------------------------------------------------------------------------------------

test('a vague word is active until the user says it is fine', () => {
  const view = applyEdits(analysis([vague('look-clean', 'clean'), vague('time-asap', 'ASAP')]), { [vagueKey('time-asap')]: { dismissed: true } }, [])
  assert.deepEqual(view.vagueTerms.map((v) => [v.term, v.dismissed]), [['clean', false], ['ASAP', true]])
})

test('vague-word and conflict edits never collide with each other or with field ids', () => {
  assert.equal(vagueKey('look-clean'), 'vague:look-clean')
  assert.notEqual(vagueKey('x'), 'conflict:x')
})

test('a brief saved before vague words existed still works', () => {
  assert.deepEqual(applyEdits(analysis(), {}, []).vagueTerms, [])
})

test('dismissing a vague word changes nothing else', () => {
  const brief = analysis([vague('look-clean', 'clean')], [item('Budget', { label: 'confirmed' })])
  const plain = applyEdits(brief, {}, [])
  const dismissed = applyEdits(brief, { [vagueKey('look-clean')]: { dismissed: true } }, [])
  assert.deepEqual(dismissed.items, plain.items)
  assert.deepEqual(dismissed.completeness, plain.completeness)
})

// --- the email -----------------------------------------------------------------------------------------

test('vague-word questions come after the real gaps', () => {
  const view = applyEdits(analysis([vague('look-clean', 'clean')], [item('Budget', { priority: 'critical' }), item('Hosting', { priority: 'optional' })]), {}, [])
  const body = buildEmail(view)!.body
  assert.match(body, /1\. Budget\?\n\nIt would also help to know:\n\n2\. Hosting\?\n3\. You wrote “clean”/)
})

test('a dismissed vague word, or one an open question already covers, is not asked about', () => {
  const dismissed = applyEdits(analysis([vague('look-clean', 'clean')]), { [vagueKey('look-clean')]: { dismissed: true } }, [])
  assert.doesNotMatch(buildEmail(dismissed)!.body, /You wrote “clean”/)
  const covered = applyEdits(analysis([vague('time-asap', 'ASAP', { question: null, covered_by: 'budget' })]), {}, [])
  assert.doesNotMatch(buildEmail(covered)!.body, /ASAP/)
})

test('an email can be made from a vague word alone, and not when there is nothing to ask', () => {
  const body = buildEmail(applyEdits(analysis([vague('look-clean', 'clean')], []), {}, []))!.body
  assert.match(body, /A few more details would help me get this right:\n\n1\. You wrote “clean”/)
  assert.equal(buildEmail(applyEdits(analysis([vague('x', 'x', { question: null })], []), {}, [])), null)
})

// --- the exports ---------------------------------------------------------------------------------------

const exported = (view: any) => buildExport(view, 'text', { includeSource: false, date: when })

test('the export lists vague words with where they appear and what to ask', () => {
  const view = applyEdits(analysis([vague('look-clean', 'clean', { spans: [span('clean', 5), span('clean', 40)] })]), {}, [])
  const [v] = exported(view).vague
  assert.equal(v.term, 'clean')
  assert.equal(v.kind, 'The look')
  assert.deepEqual(v.quotes, ['clean'])
  assert.equal(v.question, 'You wrote “clean”. What does that mean?')
})

test('the export says when a question already covers a vague word, and leaves out dismissed ones', () => {
  const covered = applyEdits(analysis([vague('time-asap', 'ASAP', { category: 'time', question: null, covered_by: 'budget' })]), {}, [])
  assert.equal(exported(covered).vague[0].coveredBy, 'Budget')
  const dismissed = applyEdits(analysis([vague('look-clean', 'clean')]), { [vagueKey('look-clean')]: { dismissed: true } }, [])
  assert.deepEqual(exported(dismissed).vague, [])
  assert.deepEqual(exported(applyEdits(analysis(), {}, [])).vague, [])
})

test('every category has a label', () => {
  assert.deepEqual(Object.keys(CATEGORY_LABEL).sort(), ['cost', 'date', 'ease', 'hedge', 'look', 'quality', 'scope', 'time'])
})

const DEFAULT = readFileSync(LAYOUT_FILE, 'utf8')

test('the built-in PDF layout shows vague words, and is silent without them', () => {
  const html = render(DEFAULT, buildPdfData(exported(applyEdits(analysis([vague('look-clean', 'clean')]), {}, [])), null))
  assert.match(html, /<h2>Vague wording to clarify<\/h2>/)
  assert.match(html, /<strong>“clean”<\/strong> <span class="status">\(The look\)<\/span>: “clean”/)
  assert.match(html, /Ask: You wrote “clean”\./)
  assert.doesNotMatch(render(DEFAULT, buildPdfData(exported(applyEdits(analysis(), {}, [])), null)), /Vague wording/)
})

test('the PDF layout shows "already asked" for a covered word, and stays valid', () => {
  const covered = applyEdits(analysis([vague('time-asap', 'ASAP', { category: 'time', question: null, covered_by: 'budget' })]), {}, [])
  assert.match(render(DEFAULT, buildPdfData(exported(covered), null)), /Already asked about, under Budget\./)
  assert.deepEqual(checkLayout(DEFAULT), { error: null, unknown: [] })
})

test('text in a vague word cannot inject HTML into the PDF layout', () => {
  const nasty = vague('look-x', '<img src=x onerror=alert(1)>', { spans: [span('<script>alert(2)</script>', 0)], question: '"><b>ask</b>' })
  const html = render(DEFAULT, buildPdfData(exported(applyEdits(analysis([nasty]), {}, [])), null))
  assert.doesNotMatch(html, /<img src=x|<script>alert|<b>ask/)
})
