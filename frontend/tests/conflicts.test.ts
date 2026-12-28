import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { applyEdits, conflictKey } from '../src/lib/edits.ts'
import { buildEmail } from '../src/lib/email.ts'
import { buildExport } from '../src/lib/export.ts'
import { render } from '../src/lib/mustache.ts'
import { buildPdfData } from '../src/lib/pdfData.ts'
import { LAYOUT_FILE } from '../scripts/seed-layout.mjs'

const when = new Date('2026-12-20T10:00:00Z')
const quote = (text: string, start: number) => ({ quote: text, start, end: start + text.length, score: 100 })

function conflict(id: string, extra: Record<string, unknown> = {}) {
  return {
    id,
    source: 'model',
    summary: 'They cannot both hold.',
    evidence: [quote('no one needs to log in', 10), quote('members will log in', 80)],
    fields: [],
    question: 'Which one should we plan for?',
    ...extra,
  }
}

const item = (label: string, extra: Record<string, unknown> = {}): any => ({
  field: label.toLowerCase(), field_label: label, label: 'missing', summary: null, evidence: [], ambiguity: null,
  question: `${label}?`, priority: 'important', settled_at: null, history: [], ...extra,
})

const analysis = (contradictions?: unknown[], items = [item('Budget')]): any => ({
  project_type: 'member site', objective: 'Logins.', template_id: 'general', template_name: 'General project',
  client_name: null, completeness: { settled: 0, total: items.length }, items, ...(contradictions ? { contradictions } : {}),
})

// --- dismissing --------------------------------------------------------------------------------

test('a conflict is active until the user says it is not one', () => {
  const brief = analysis([conflict('a'), conflict('b')])
  const view = applyEdits(brief, { [conflictKey('b')]: { dismissed: true } }, [])
  assert.deepEqual(view.contradictions.map((c) => [c.id, c.dismissed]), [['a', false], ['b', true]])
})

test('dismissing and restoring is just an edit, so it is saved with the brief', () => {
  const brief = analysis([conflict('a')])
  assert.equal(applyEdits(brief, {}, []).contradictions[0].dismissed, false)
  assert.equal(applyEdits(brief, { [conflictKey('a')]: { dismissed: true } }, []).contradictions[0].dismissed, true)
  assert.match(conflictKey('model-10-80'), /^conflict:/) // never clashes with a template field id
})

test('a brief saved before conflicts existed still works', () => {
  assert.deepEqual(applyEdits(analysis(), {}, []).contradictions, [])
})

test('a conflict edit does not touch the items or the settled count', () => {
  const brief = analysis([conflict('a')], [item('Budget', { label: 'confirmed' })])
  const plain = applyEdits(brief, {}, [])
  const dismissed = applyEdits(brief, { [conflictKey('a')]: { dismissed: true } }, [])
  assert.deepEqual(dismissed.items, plain.items)
  assert.deepEqual(dismissed.completeness, plain.completeness)
})

// --- the email -------------------------------------------------------------------------------------

test('a conflict is asked first, in the group that holds up the quote', () => {
  const view = applyEdits(analysis([conflict('a')], [item('Budget', { priority: 'critical' }), item('Hosting', { priority: 'optional' })]), {}, [])
  const body = buildEmail(view)!.body
  assert.match(body, /Before I put a quote together[\s\S]*1\. Which one should we plan for\?\n2\. Budget\?/)
  assert.match(body, /It would also help to know:\n\n3\. Hosting\?/)
})

test('a dismissed conflict is not asked about', () => {
  const view = applyEdits(analysis([conflict('a')]), { [conflictKey('a')]: { dismissed: true } }, [])
  assert.doesNotMatch(buildEmail(view)!.body, /Which one should we plan for/)
})

test('an email can be made from a conflict alone, and not when there is nothing to ask', () => {
  assert.match(buildEmail(applyEdits(analysis([conflict('a')], []), {}, []))!.body, /Which one should we plan for\?/)
  assert.equal(buildEmail(applyEdits(analysis([], []), {}, [])), null)
})

test('a conflict without a question adds nothing to the email', () => {
  const view = applyEdits(analysis([conflict('a', { question: null })], []), {}, [])
  assert.equal(buildEmail(view), null)
})

// --- the exports -----------------------------------------------------------------------------------------

const exported = (view: any) => buildExport(view, 'text', { includeSource: false, date: when })

test('the export lists active conflicts, with both quotes and the question', () => {
  const doc = exported(applyEdits(analysis([conflict('a')]), {}, []))
  assert.deepEqual(doc.conflicts, [{ kind: 'Conflict', summary: 'They cannot both hold.', quotes: ['no one needs to log in', 'members will log in'], question: 'Which one should we plan for?' }])
})

test('the export leaves out dismissed conflicts', () => {
  const view = applyEdits(analysis([conflict('a')]), { [conflictKey('a')]: { dismissed: true } }, [])
  assert.deepEqual(exported(view).conflicts, [])
  assert.deepEqual(exported(applyEdits(analysis(), {}, [])).conflicts, [])
})

const DEFAULT = readFileSync(LAYOUT_FILE, 'utf8')

test('the built-in PDF layout shows conflicts with both quotes, and is silent without them', () => {
  const withOne = render(DEFAULT, buildPdfData(exported(applyEdits(analysis([conflict('a')]), {}, [])), null))
  assert.match(withOne, /<h2>Conflicts and risks to resolve<\/h2>/)
  assert.match(withOne, /Client wrote: “no one needs to log in”/)
  assert.match(withOne, /Client wrote: “members will log in”/)
  assert.match(withOne, /Ask: Which one should we plan for\?/)

  const none = render(DEFAULT, buildPdfData(exported(applyEdits(analysis(), {}, [])), null))
  assert.doesNotMatch(none, /Conflicts to resolve/)
})

test('text in a conflict cannot inject HTML into the PDF layout', () => {
  const nasty = conflict('a', { summary: '<img src=x onerror=alert(1)>', evidence: [quote('<script>alert(2)</script>', 0), quote('"><b>', 40)] })
  const html = render(DEFAULT, buildPdfData(exported(applyEdits(analysis([nasty]), {}, [])), null))
  assert.doesNotMatch(html, /<img src=x|<script>alert|<b>/)
})
