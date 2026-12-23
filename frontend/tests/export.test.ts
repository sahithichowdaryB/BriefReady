import assert from 'node:assert/strict'
import { test } from 'node:test'
import { buildExport, DISCLAIMER, fileStem } from '../src/lib/export.ts'

const when = new Date('2026-12-20T10:00:00Z')

function item(field: string, label: string, extra: Record<string, unknown> = {}) {
  return {
    field,
    field_label: field.replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase()),
    label,
    summary: null,
    evidence: [],
    ambiguity: null,
    question: null,
    priority: 'important',
    settled_at: null,
    history: [],
    edited: false,
    addedByYou: false,
    ...extra,
  }
}

const quote = (text: string) => ({ quote: text, start: 0, end: text.length, score: 100 })

function brief(items: unknown[], extra: Record<string, unknown> = {}): any {
  return {
    project_type: 'member database upgrade',
    objective: 'Replace the spreadsheet.',
    template_id: 'web_application',
    template_name: 'Web application',
    client_name: null,
    completeness: { settled: items.filter((i: any) => i.label === 'confirmed').length, total: items.length },
    items,
    ...extra,
  }
}

const sample = () =>
  brief([
    item('existing_system', 'confirmed', { summary: 'Kept in an Excel sheet.', evidence: [quote('an Excel spreadsheet')] }),
    item('project_type', 'unclear', {
      summary: 'Wants something online.',
      evidence: [quote('something online')],
      ambiguity: 'Website, app or portal?',
      question: 'Should this be a website, a web app or a portal?',
      priority: 'critical',
    }),
    item('budget', 'missing', { question: 'Do you have a budget in mind?', priority: 'important' }),
    item('hosting', 'missing', { question: null, priority: 'optional' }),
  ])

test('the checklist holds Confirmed items only', () => {
  const doc = buildExport(sample(), 'text', { includeSource: false, date: when })
  assert.deepEqual(doc.confirmed.map((i) => i.label), ['Existing system'])
})

test('open items are split by priority, and skipped questions are listed separately', () => {
  const doc = buildExport(sample(), 'text', { includeSource: false, date: when })
  assert.deepEqual(doc.needed.map((i) => i.label), ['Project type'])
  assert.deepEqual(doc.helpful.map((i) => i.label), ['Budget'])
  assert.deepEqual(doc.notAsked.map((i) => i.label), ['Hosting'])
  const [needed] = doc.needed
  assert.equal(needed.status, 'unclear')
  assert.match(needed.question ?? '', /^Should this be a website/)
  assert.equal(needed.unsettled, 'Website, app or portal?')
  assert.equal(doc.notAsked[0].question, null)
})

test('an item the user confirmed without a client quote is marked as theirs', () => {
  const b = brief([item('budget', 'confirmed', { summary: 'About 3000, said on the phone.', addedByYou: true })])
  const [added] = buildExport(b, '', { includeSource: false, date: when }).confirmed
  assert.equal(added.summary, 'About 3000, said on the phone.')
  assert.equal(added.addedByYou, true)
  assert.deepEqual(added.quotes, [])
})

test("an item the user reworded keeps the client's quote but says it was edited", () => {
  const b = brief([
    item('budget', 'confirmed', { summary: 'About 3000, said on the phone', evidence: [quote("it can't be too expensive")], edited: true }),
    item('hosting', 'missing', { question: 'Hosting?', edited: true }),
  ])
  const doc = buildExport(b, '', { includeSource: false, date: when })
  assert.deepEqual(doc.confirmed.map((i) => [i.summary, i.quotes, i.edited, i.addedByYou]), [['About 3000, said on the phone', ["it can't be too expensive"], true, false]])
  assert.equal([...doc.needed, ...doc.helpful, ...doc.notAsked][0].edited, true)
})

test("the user's edits are what gets exported, not the original analysis", () => {
  const b = brief([
    item('budget', 'confirmed', { summary: 'Edited wording', evidence: [], addedByYou: true, edited: true, ambiguity: 'old note' }),
    item('hosting', 'unclear', { edited: true, ambiguity: 'stale note', question: null }),
  ])
  const doc = buildExport(b, '', { includeSource: false, date: when })
  assert.equal(doc.confirmed[0].summary, 'Edited wording')
  assert.deepEqual([...doc.needed, ...doc.helpful, ...doc.notAsked].map((i) => i.unsettled), [null])
})

test("the client's request is included only when asked for", () => {
  const text = 'First line.\n\nSecond *line*.'
  assert.equal(buildExport(sample(), text, { includeSource: false, date: when }).sourceText, null)
  assert.equal(buildExport(sample(), text, { includeSource: true, date: when }).sourceText, text)
})

test('every export carries the settled count, the date and the checklist name', () => {
  const doc = buildExport(sample(), '', { includeSource: false, date: when })
  assert.match(DISCLAIMER, /not a contract and not legal advice/)
  assert.deepEqual([doc.settled, doc.total, doc.date, doc.checklist], [1, 4, '20 December 2026', 'the Web application checklist'])
})

test('the general checklist is named plainly', () => {
  const b = brief(sample().items, { template_id: 'general', template_name: 'General project' })
  assert.equal(buildExport(b, '', { includeSource: false, date: when }).checklist, 'the general checklist')
})

test('a long title is cut at a whole word, with no stray dashes', () => {
  const long = buildExport(brief([], { project_type: 'member database upgrade with member login and fee tracking' }), '', { includeSource: false, date: when })
  const name = fileStem(long, when)
  assert.equal(name, 'brief-member-database-upgrade-with-member-login-and-fee-2026-12-20')
  assert.doesNotMatch(name, /--/)
})

test('file names are tidy', () => {
  const doc = buildExport(sample(), '', { includeSource: false, date: when })
  assert.equal(fileStem(doc, when), 'brief-member-database-upgrade-2026-12-20')
  const odd = buildExport(brief([], { project_type: '  !!! ' }), '', { includeSource: false, date: when })
  assert.equal(fileStem(odd, when), 'brief-2026-12-20')
})
