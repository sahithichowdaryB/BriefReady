import assert from 'node:assert/strict'
import { test } from 'node:test'
import { applyAsks } from '../src/lib/asks.ts'
import { applyEdits, conflictKey, vagueKey } from '../src/lib/edits.ts'
import { buildTimeline } from '../src/lib/history.ts'
import { applyReplies, dayToIso } from '../src/lib/replies.ts'

const FOUND = '2026-12-20T10:00:00.000Z'
const item = (field: string, label: string, extra: Record<string, unknown> = {}): any => ({
  field, field_label: field[0].toUpperCase() + field.slice(1), label, summary: null, evidence: [], ambiguity: null,
  question: label === 'confirmed' ? null : `${field}?`, priority: 'important', settled_at: null,
  history: [{ at: FOUND, kind: 'found', source: 'initial request', evidence: null }], ...extra,
})
const analysis = (items: any[], extra: Record<string, unknown> = {}): any => ({
  project_type: 'site', objective: 'A site.', template_id: 'general', template_name: 'General project',
  client_name: null, completeness: { settled: 0, total: items.length }, items, ...extra,
})
const ask = (id: string, fields: string[], sent_on: string, at = '2026-12-23T09:00:00.000Z'): any => ({ id, at, sent_on, fields })
const reply = (id: string, received_on: string, answers: any[], at = '2026-12-24T09:00:00.000Z'): any => ({ id, at, received_on, text: 't', answers })
const answer = (field: string, label: string, quote: string, from?: string): any => ({ field, label, summary: 's', evidence: [{ quote, start: 0, end: quote.length, score: 100 }], ambiguity: null, ...(from ? { from } : {}) })

function timeline(over: Record<string, unknown> = {}) {
  const base = (over.analysis as any) ?? analysis([item('budget', 'missing'), item('hosting', 'missing'), item('deadline', 'confirmed')])
  const replies = (over.replies as any[]) ?? []
  return buildTimeline({ analysis: base, current: applyReplies(base, replies), replies, asks: (over.asks as any[]) ?? [], edits: (over.edits as any) ?? {} })
}

// --- the story, in order -------------------------------------------------------------------------------------

test('every brief starts with when it was analysed, and what was found', () => {
  const [first] = timeline()
  assert.deepEqual([first.kind, first.at, first.title], ['analysed', FOUND, 'Request analysed'])
  assert.equal(first.lines[0], '3 decisions checked: 1 settled, 0 unclear, 2 missing.')
})

test('conflicts and vague words found at analysis are counted, and left out when there are none', () => {
  assert.equal(timeline().at(0)!.lines.length, 1)
  const withBoth = timeline({ analysis: analysis([item('budget', 'missing')], { contradictions: [{ id: 'a' }, { id: 'b' }], vague_terms: [{ id: 'v' }] }) })
  assert.deepEqual(withBoth[0].lines.slice(1), ['2 conflicts found in the request.', '1 vague word flagged.'])
})

test('asked, replied and changed fall in the order they happened, whatever order they were entered', () => {
  const events = timeline({
    replies: [reply('r1', '2026-12-26', [answer('budget', 'confirmed', '3000', 'missing')])],
    asks: [ask('a1', ['budget', 'hosting'], '2026-12-22')],
    edits: { hosting: { label: 'unclear', at: '2026-12-27T10:00:00.000Z' } },
  })
  assert.deepEqual(events.map((e) => e.kind), ['analysed', 'asked', 'replied', 'changed'])
})

test('on the same day, asked comes before replied, which comes before your change', () => {
  const day = '2026-12-22'
  const events = timeline({
    replies: [reply('r1', day, [answer('budget', 'confirmed', '3000')])],
    asks: [ask('a1', ['budget'], day)],
    edits: { hosting: { label: 'unclear', at: dayToIso(day) } },
  })
  assert.deepEqual(events.slice(1).map((e) => e.kind), ['asked', 'replied', 'changed'])
})

// --- asked ------------------------------------------------------------------------------------------------------

test('an ask is dated the day the user sent the questions, and keeps when it was recorded', () => {
  const e = timeline({ asks: [ask('a1', ['budget', 'hosting'], '2026-12-22', '2026-12-23T09:00:00.000Z')] })[1]
  assert.deepEqual([e.kind, e.at, e.recordedAt, e.askId], ['asked', dayToIso('2026-12-22'), '2026-12-23T09:00:00.000Z', 'a1'])
  assert.deepEqual(e.lines, ['Asked about: Budget, Hosting.'])
})

test('a recorded ask adds a dated "asked" entry to each decision it covers, and changes nothing else', () => {
  const brief = analysis([item('budget', 'missing'), item('hosting', 'missing')])
  const frozen = JSON.parse(JSON.stringify(brief))
  const out = applyAsks(brief, [ask('a1', ['budget'], '2026-12-22')])
  assert.deepEqual(brief, frozen)
  const asked = out.items[0].history.at(-1)
  assert.deepEqual([asked.kind, asked.at, asked.source, asked.recordedAt], ['asked', dayToIso('2026-12-22'), 'recorded by you', '2026-12-23T09:00:00.000Z'])
  assert.equal(out.items[1].history.length, 1)
  assert.equal(applyAsks(brief, []), brief)
})

// --- replied ----------------------------------------------------------------------------------------------------

test('a reply is dated the day the client wrote it, with what it changed and their words', () => {
  const e = timeline({ replies: [reply('r1', '2026-12-26', [answer('budget', 'confirmed', 'about 3000 euros', 'missing'), answer('hosting', 'unclear', 'not sure yet', 'missing')])] })[1]
  assert.deepEqual([e.kind, e.at, e.recordedAt], ['replied', dayToIso('2026-12-26'), '2026-12-24T09:00:00.000Z'])
  assert.deepEqual(e.lines, ['Budget: Missing → Confirmed', 'Hosting: Missing → Unclear'])
  assert.deepEqual(e.quotes, ['about 3000 euros', 'not sure yet'])
})

test('a reply saved before the "from" was kept still reads sensibly', () => {
  assert.deepEqual(timeline({ replies: [reply('r1', '2026-12-26', [answer('budget', 'confirmed', '3000')])] })[1].lines, ['Budget: Confirmed'])
})

// --- the user's own changes ----------------------------------------------------------------------------------------

test('a change says what it changed from, and when', () => {
  const e = timeline({ edits: { budget: { label: 'confirmed', at: '2026-12-27T10:00:00.000Z' } } }).at(-1)!
  assert.deepEqual([e.kind, e.at, e.title, e.lines], ['changed', '2026-12-27T10:00:00.000Z', 'You changed Budget', ['Status: Missing → Confirmed']])
})

test('a change is measured against what the replies had already done, not the original analysis', () => {
  const e = timeline({
    replies: [reply('r1', '2026-12-26', [answer('budget', 'confirmed', '3000')])],
    edits: { budget: { label: 'unclear', at: '2026-12-28T10:00:00.000Z' } },
  }).at(-1)!
  assert.deepEqual(e.lines, ['Status: Confirmed → Unclear'])
})

test('rewording and "don\'t ask" are noted, and an edit that changes nothing is not', () => {
  const t = timeline({ edits: { budget: { summary: 'Around 3000', skipQuestion: true, at: '2026-12-27T10:00:00.000Z' }, hosting: { label: 'missing', summary: '', at: '2026-12-27T11:00:00.000Z' } } })
  assert.deepEqual(t.filter((e) => e.kind === 'changed').map((e) => [e.title, e.lines]), [['You changed Budget', ['Wording changed.', 'Marked “don’t ask the client”.']]])
})

test('dismissing a conflict or a vague word is a dated entry; restoring leaves none', () => {
  const brief = analysis([item('budget', 'missing')], { contradictions: [{ id: 'model-1-9', summary: 'They cannot both hold.' }], vague_terms: [{ id: 'look-clean', term: 'clean' }] })
  const t = timeline({ analysis: brief, edits: { [conflictKey('model-1-9')]: { dismissed: true, at: '2026-12-27T10:00:00.000Z' }, [vagueKey('look-clean')]: { dismissed: true, at: '2026-12-27T11:00:00.000Z' } } })
  assert.deepEqual(t.filter((e) => e.kind === 'dismissed').map((e) => [e.title, e.lines]), [['You marked a conflict as not a conflict', ['They cannot both hold.']], ['You marked “clean” as fine as it is', []]])
})

test('edits made before dates were kept go last, marked as having no date', () => {
  const t = timeline({ asks: [ask('a1', ['budget'], '2026-12-22')], edits: { budget: { label: 'confirmed' } } })
  assert.deepEqual(t.map((e) => [e.kind, e.at === null]), [['analysed', false], ['asked', false], ['changed', true]])
})

test('an edit for a decision the brief no longer has is ignored', () => {
  assert.deepEqual(timeline({ edits: { colour: { label: 'confirmed', at: FOUND } } }).map((e) => e.kind), ['analysed'])
})

// --- honesty ---------------------------------------------------------------------------------------------------------------

test('the timeline only adds up what was kept: it never mutates the inputs', () => {
  const brief = analysis([item('budget', 'missing')])
  const frozen = JSON.parse(JSON.stringify(brief))
  const replies = [reply('r1', '2026-12-26', [answer('budget', 'confirmed', '3000')])]
  const edits = { budget: { label: 'unclear', at: FOUND } }
  const asks = [ask('a1', ['budget'], '2026-12-22')]
  const copies = JSON.parse(JSON.stringify({ replies, edits, asks }))
  buildTimeline({ analysis: brief, current: applyReplies(brief, replies), replies, asks, edits: edits as any })
  assert.deepEqual(brief, frozen)
  assert.deepEqual({ replies, edits, asks }, copies)
})

test('removing a reply or an ask removes its entry and nothing else', () => {
  const replies = [reply('r1', '2026-12-26', [answer('budget', 'confirmed', '3000')])]
  const asks = [ask('a1', ['budget'], '2026-12-22')]
  assert.deepEqual(timeline({ replies, asks }).map((e) => e.kind), ['analysed', 'asked', 'replied'])
  assert.deepEqual(timeline({ replies, asks: [] }).map((e) => e.kind), ['analysed', 'replied'])
  assert.deepEqual(timeline({ replies: [], asks }).map((e) => e.kind), ['analysed', 'asked'])
})

test('the user\'s edits still apply on top, so the timeline and the screen tell the same story', () => {
  const view = applyEdits(applyReplies(analysis([item('budget', 'missing')]), [reply('r1', '2026-12-26', [answer('budget', 'confirmed', '3000')])]), { budget: { label: 'unclear', at: FOUND } }, [])
  assert.equal(view.items[0].label, 'unclear')
})
