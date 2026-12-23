import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { applyEdits } from '../src/lib/edits.ts'
import { buildEmail } from '../src/lib/email.ts'
import { buildExport } from '../src/lib/export.ts'
import { render } from '../src/lib/mustache.ts'
import { buildPdfData, checkLayout } from '../src/lib/pdfData.ts'
import { applyReplies, dayOf, dayToIso, isDay, isValidReceivedDay, openFieldsOf, receivedOn, todayDay } from '../src/lib/replies.ts'
import { LAYOUT_FILE } from '../scripts/seed-layout.mjs'

const when = new Date('2026-12-23T10:00:00Z')
const REPLIED = '2026-12-22T12:00:00.000Z' // recorded at midday UTC, the same calendar day almost everywhere
const quote = (text: string, start = 0) => ({ quote: text, start, end: start + text.length, score: 100 })

const item = (field: string, label: string, extra: Record<string, unknown> = {}): any => ({
  field, field_label: field[0].toUpperCase() + field.slice(1), label, summary: null, evidence: [], ambiguity: null,
  question: label === 'confirmed' ? null : `${field}?`, priority: 'important', settled_at: null,
  history: [{ at: '2026-12-20T10:00:00.000Z', kind: 'found', source: 'initial request', evidence: null }], ...extra,
})

const analysis = (items: any[]): any => ({
  project_type: 'site', objective: 'A site.', template_id: 'general', template_name: 'General project',
  client_name: null, completeness: { settled: items.filter((i) => i.label === 'confirmed').length, total: items.length }, items,
})

const answer = (field: string, label: string, text: string, extra: Record<string, unknown> = {}): any => ({
  field, label, summary: `About ${field}.`, evidence: [quote(text)], ambiguity: null, ...extra,
})
const reply = (id: string, answers: any[], at = REPLIED, received_on?: string): any => ({ id, at, ...(received_on ? { received_on } : {}), text: 'reply text', answers })
const byField = (brief: any, field: string) => brief.items.find((i: any) => i.field === field)

// --- layering ---------------------------------------------------------------------------------------------

test('with no replies the brief is returned as it is', () => {
  const brief = analysis([item('budget', 'missing')])
  assert.equal(applyReplies(brief, []), brief)
})

test('a reply that settles a missing decision confirms it, with the client\'s words and the date', () => {
  const brief = analysis([item('budget', 'missing'), item('deadline', 'missing')])
  const out = applyReplies(brief, [reply('r1', [answer('budget', 'confirmed', 'about 3000 euros')])])
  const budget = byField(out, 'budget')
  assert.equal(budget.label, 'confirmed')
  assert.equal(budget.summary, 'About budget.')
  assert.equal(budget.question, null)
  assert.equal(budget.settled_at, dayToIso('2026-12-22'))
  assert.equal(budget.answers[0].evidence[0].quote, 'about 3000 euros')
  assert.equal(budget.answers[0].replyId, 'r1')
  assert.equal(byField(out, 'deadline').label, 'missing') // untouched
  assert.equal(out.completeness.settled, 1)
})

test('each answer adds a dated "answered" event and nothing is overwritten', () => {
  const out = applyReplies(analysis([item('budget', 'missing')]), [reply('r1', [answer('budget', 'confirmed', 'about 3000 euros')])])
  const [found, answered] = byField(out, 'budget').history
  assert.equal(found.kind, 'found')
  assert.deepEqual([answered.kind, answered.at, answered.evidence.quote], ['answered', dayToIso('2026-12-22'), 'about 3000 euros'])
})

test('an answer that leaves it open moves "missing" on to "unclear" and keeps asking', () => {
  const out = applyReplies(analysis([item('hosting', 'missing')]), [reply('r1', [answer('hosting', 'unclear', 'not sure yet', { ambiguity: 'Wants a suggestion' })])])
  const hosting = byField(out, 'hosting')
  assert.deepEqual([hosting.label, hosting.ambiguity, hosting.question], ['unclear', 'Wants a suggestion', 'hosting?'])
  assert.equal(out.completeness.settled, 0)
})

test('a decision that was unclear can be settled by a later reply', () => {
  const brief = analysis([item('budget', 'unclear', { ambiguity: 'No amount', summary: 'Wants it cheap' })])
  const out = applyReplies(brief, [reply('r1', [answer('budget', 'confirmed', '3000')])])
  assert.deepEqual([byField(out, 'budget').label, byField(out, 'budget').ambiguity], ['confirmed', null])
})

test('a decision that was settled already is left alone, whatever a reply says', () => {
  const brief = analysis([item('budget', 'confirmed', { summary: 'Original.', evidence: [quote('5000')] })])
  const out = applyReplies(brief, [reply('r1', [answer('budget', 'confirmed', '9000')])])
  assert.deepEqual(byField(out, 'budget'), byField(brief, 'budget'))
})

test('several replies: the latest confirming answer provides the wording, all are kept', () => {
  const out = applyReplies(analysis([item('budget', 'missing')]), [
    reply('r1', [answer('budget', 'unclear', 'maybe 2000', { summary: 'Maybe 2000.' })], '2026-12-21T09:00:00.000Z'),
    reply('r2', [answer('budget', 'confirmed', 'it is 3000', { summary: 'It is 3000.' })], REPLIED),
  ])
  const budget = byField(out, 'budget')
  assert.deepEqual([budget.label, budget.summary, budget.answers.length, budget.history.length], ['confirmed', 'It is 3000.', 2, 3])
})

test('answers for a decision the brief does not have are ignored', () => {
  const brief = analysis([item('budget', 'missing')])
  const out = applyReplies(brief, [reply('r1', [answer('colour', 'confirmed', 'blue')])])
  assert.deepEqual(out.items, brief.items)
})

test('the original analysis is never changed, so removing a reply puts it back exactly', () => {
  const brief = analysis([item('budget', 'missing'), item('hosting', 'unclear')])
  const frozen = JSON.parse(JSON.stringify(brief))
  const replies = [reply('r1', [answer('budget', 'confirmed', '3000')]), reply('r2', [answer('hosting', 'confirmed', 'we have a domain')])]
  applyReplies(brief, replies)
  assert.deepEqual(brief, frozen)
  assert.deepEqual(applyReplies(brief, replies.slice(1)).items.find((i: any) => i.field === 'budget'), frozen.items[0])
})

// --- with the user's own edits on top -------------------------------------------------------------------------

test('the user\'s edits have the last word over a reply', () => {
  const view = applyEdits(applyReplies(analysis([item('budget', 'missing')]), [reply('r1', [answer('budget', 'confirmed', '3000')])]), { budget: { label: 'unclear' } }, [])
  assert.equal(byField(view, 'budget').label, 'unclear')
})

test('something a reply confirmed is the client\'s word, not "added by you"', () => {
  const brief = applyReplies(analysis([item('budget', 'missing')]), [reply('r1', [answer('budget', 'confirmed', '3000')])])
  assert.equal(byField(applyEdits(brief, { budget: { summary: 'Reworded' } }, []), 'budget').addedByYou, false)
  const noReply = analysis([item('budget', 'missing')])
  assert.equal(byField(applyEdits(noReply, { budget: { label: 'confirmed' } }, []), 'budget').addedByYou, true)
})

// --- what is still open ----------------------------------------------------------------------------------------

test('only the open decisions are offered to be matched, with what was left open and what was asked', () => {
  const items = [item('budget', 'confirmed'), item('deadline', 'unclear', { ambiguity: 'No date', question: 'By when exactly?' }), item('hosting', 'missing')]
  assert.deepEqual(openFieldsOf(items), [
    { field: 'deadline', label: 'unclear', ambiguity: 'No date', asked: 'By when exactly?' },
    { field: 'hosting', label: 'missing', ambiguity: null, asked: 'hosting?' },
  ])
})

test('once a reply settles a decision it is no longer open, nor asked in the email', () => {
  const view = applyEdits(applyReplies(analysis([item('budget', 'missing'), item('hosting', 'missing')]), [reply('r1', [answer('budget', 'confirmed', '3000')])]), {}, [])
  assert.deepEqual(openFieldsOf(view.items).map((o) => o.field), ['hosting'])
  assert.doesNotMatch(buildEmail(view)!.body, /budget\?/)
  assert.match(buildEmail(view)!.body, /hosting\?/)
})

// --- the exports ---------------------------------------------------------------------------------------------------

const exported = (view: any) => buildExport(view, 'text', { includeSource: false, date: when })
const settledByReply = () =>
  applyEdits(applyReplies(analysis([item('budget', 'missing', { field_label: 'Budget range' })]), [reply('r1', [answer('budget', 'confirmed', 'about 3000 euros')])]), {}, [])

test('the export shows what the client replied, and when, under the decision it settled', () => {
  const [settled] = exported(settledByReply()).confirmed
  assert.equal(settled.label, 'Budget range')
  assert.deepEqual(settled.answers, [{ on: '22 December 2026', quote: 'about 3000 euros' }])
  assert.equal(settled.addedByYou, false)
  assert.equal(settled.edited, false)
})

test('the export also shows a reply that left a decision open', () => {
  const view = applyEdits(applyReplies(analysis([item('hosting', 'missing')]), [reply('r1', [answer('hosting', 'unclear', 'not sure yet')])]), {}, [])
  const open = exported(view)
  const [held] = [...open.needed, ...open.helpful, ...open.notAsked]
  assert.equal(held.status, 'unclear')
  assert.deepEqual(held.answers, [{ on: '22 December 2026', quote: 'not sure yet' }])
})

const DEFAULT = readFileSync(LAYOUT_FILE, 'utf8')

test('the built-in PDF layout shows the client\'s replies, and stays valid', () => {
  assert.deepEqual(checkLayout(DEFAULT), { error: null, unknown: [] })
  assert.match(render(DEFAULT, buildPdfData(exported(settledByReply()), null)), /Client replied on 22 December 2026: “about 3000 euros”/)
  assert.doesNotMatch(render(DEFAULT, buildPdfData(exported(applyEdits(analysis([item('budget', 'missing')]), {}, [])), null)), /Client replied/)
})

test('text in a reply cannot inject HTML into the PDF layout', () => {
  const nasty = applyEdits(applyReplies(analysis([item('budget', 'missing')]), [reply('r1', [answer('budget', 'confirmed', '<img src=x onerror=alert(1)>')])]), {}, [])
  assert.doesNotMatch(render(DEFAULT, buildPdfData(exported(nasty), null)), /<img src=x/)
})

// --- the dated record ------------------------------------------------------------------------------------------

test('an answer is dated the day the client wrote it, and also keeps when the app recorded it', () => {
  const recorded = '2026-12-23T12:00:00.000Z'
  const out = applyReplies(analysis([item('budget', 'missing')]), [reply('r1', [answer('budget', 'confirmed', '3000')], recorded, '2026-12-19')])
  const budget = byField(out, 'budget')
  assert.equal(budget.answers[0].receivedOn, '2026-12-19')
  assert.equal(budget.answers[0].at, recorded)
  assert.equal(budget.settled_at, dayToIso('2026-12-19'))
  const answered = budget.history.at(-1)
  assert.deepEqual([answered.at, answered.recordedAt], [dayToIso('2026-12-19'), recorded])
})

test('a reply saved before the received day existed falls back to the day it was recorded', () => {
  const old = reply('r1', [answer('budget', 'confirmed', '3000')], '2026-12-22T12:00:00.000Z')
  assert.equal(receivedOn(old), todayDay(new Date('2026-12-22T12:00:00.000Z')))
  assert.equal(byField(applyReplies(analysis([item('budget', 'missing')]), [old]), 'budget').answers[0].receivedOn, receivedOn(old))
})

test('a damaged received day is ignored rather than trusted', () => {
  const broken = { ...reply('r1', [answer('budget', 'confirmed', '3000')]), received_on: '2026-02-30' }
  assert.equal(receivedOn(broken), todayDay(new Date(REPLIED)))
})

test('each answer remembers what it changed', () => {
  const settled = applyReplies(analysis([item('budget', 'missing')]), [reply('r1', [answer('budget', 'confirmed', '3000', { from: 'missing' })])])
  assert.deepEqual(byField(settled, 'budget').history.at(-1).change, { from: 'missing', to: 'confirmed' })
  const halfway = applyReplies(analysis([item('hosting', 'unclear')]), [reply('r1', [answer('hosting', 'confirmed', 'we have one', { from: 'unclear' })])])
  assert.deepEqual(byField(halfway, 'hosting').history.at(-1).change, { from: 'unclear', to: 'confirmed' })
  // an older reply, saved without "from": the decision's own state at the time is used
  const older = applyReplies(analysis([item('budget', 'missing')]), [reply('r1', [answer('budget', 'confirmed', '3000')])])
  assert.deepEqual(byField(older, 'budget').history.at(-1).change, { from: 'missing', to: 'confirmed' })
})

test('answers are ordered by when the client wrote them, not by the order they were entered', () => {
  const out = applyReplies(analysis([item('budget', 'missing')]), [
    reply('entered-first', [answer('budget', 'confirmed', 'it is 3000', { summary: 'It is 3000.' })], '2026-12-23T12:00:00.000Z', '2026-12-22'),
    reply('entered-second', [answer('budget', 'unclear', 'maybe 2000', { summary: 'Maybe 2000.' })], '2026-12-24T12:00:00.000Z', '2026-12-20'),
  ])
  const budget = byField(out, 'budget')
  assert.deepEqual(budget.answers.map((a: any) => a.replyId), ['entered-second', 'entered-first']) // 20 Dec, then 22 Dec
  assert.equal(budget.summary, 'It is 3000.')
  assert.deepEqual(budget.history.slice(1).map((e: any) => e.at), [dayToIso('2026-12-20'), dayToIso('2026-12-22')])
})

test('correcting a reply\'s day re-dates its answers and leaves the analysis alone', () => {
  const brief = analysis([item('budget', 'missing')])
  const frozen = JSON.parse(JSON.stringify(brief))
  const r = reply('r1', [answer('budget', 'confirmed', '3000')], REPLIED, '2026-12-22')
  assert.equal(byField(applyReplies(brief, [{ ...r, received_on: '2026-12-18' }]), 'budget').answers[0].receivedOn, '2026-12-18')
  assert.deepEqual(brief, frozen)
})

test('the day a reply may be given must be real and not in the future', () => {
  const now = new Date(2026, 11, 23, 15, 0) // 23 December 2026, 3pm local
  assert.equal(todayDay(now), '2026-12-23')
  for (const ok of ['2026-12-23', '2026-12-01', '2025-02-28']) assert.equal(isValidReceivedDay(ok, now), true, ok)
  for (const bad of ['2026-12-24', '2027-01-01', '2026-02-30', '2026-13-01', '2026-00-10', '22/12/2026', 'yesterday', '', null, undefined, 20261222]) {
    assert.equal(isValidReceivedDay(bad as any, now), false, String(bad))
  }
  assert.equal(isDay('2024-02-29'), true) // a leap day
  assert.equal(isDay('2026-02-29'), false)
})

test('days read as the day they are, whatever the time zone', () => {
  assert.equal(dayOf('2026-12-22'), '22 December 2026')
  assert.equal(dayOf('2026-01-01'), '1 January 2026')
  assert.equal(new Date(dayToIso('2026-12-22')).getDate(), 22)
})

test('the exports use the day the client wrote it', () => {
  const view = applyEdits(applyReplies(analysis([item('budget', 'missing', { field_label: 'Budget range' })]), [reply('r1', [answer('budget', 'confirmed', 'about 3000 euros')], '2026-12-23T12:00:00.000Z', '2026-12-18')]), {}, [])
  assert.deepEqual(buildExport(view, 'text', { includeSource: false, date: when }).confirmed[0].answers, [{ on: '18 December 2026', quote: 'about 3000 euros' }])
})
