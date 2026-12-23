import assert from 'node:assert/strict'
import test from 'node:test'
import { analysedDay, applyDates, describeDate, longDay, sentOnOf, suggestDate } from '../src/lib/dates.ts'
import { applyEdits } from '../src/lib/edits.ts'
import { summarise } from '../src/lib/status.ts'

// Tuesday 22 December 2026
const SENT = '2026-12-22'
const at = (quote: string, sent = SENT) => suggestDate(quote, sent)

test('tomorrow and the day after, counted from the day it was sent', () => {
  assert.deepEqual(at('tomorrow'), { text: 'Wednesday 23 December 2026', exact: true })
  assert.deepEqual(at('day after tomorrow'), { text: 'Thursday 24 December 2026', exact: true })
  assert.deepEqual(at('the day after tomorrow'), { text: 'Thursday 24 December 2026', exact: true })
})

test('the same words give a different day when the message was sent on a different day', () => {
  assert.equal(at('day after tomorrow', '2026-12-30')?.text, 'Friday 1 January 2027') // across the new year
  assert.equal(at('tomorrow', '2028-02-28')?.text, 'Tuesday 29 February 2028') // a leap day
  assert.equal(at('tomorrow', '2026-12-31')?.text, 'Friday 1 January 2027')
})

test('in some days or weeks, in digits or words', () => {
  assert.equal(at('in 3 days')?.text, 'Friday 25 December 2026')
  assert.equal(at('in three days')?.text, 'Friday 25 December 2026')
  assert.equal(at('within two weeks')?.text, 'Tuesday 5 January 2027')
  assert.equal(at('in a week')?.text, 'Tuesday 29 December 2026')
  assert.equal(at('in a day')?.text, 'Wednesday 23 December 2026')
})

test('"in a few days" has no definite day', () => {
  assert.equal(at('in a few days'), null)
  assert.equal(at('in a couple of weeks'), null)
})

test('a named day is the next time it comes round, and today counts', () => {
  assert.deepEqual(at('by Friday'), { text: 'Friday 25 December 2026', exact: true })
  assert.deepEqual(at('this Thursday'), { text: 'Thursday 24 December 2026', exact: true })
  assert.deepEqual(at('until Tuesday'), { text: 'Tuesday 22 December 2026', exact: true })
  assert.equal(at('by Friday', '2026-12-25')?.text, 'Friday 25 December 2026')
})

test('"next Friday" is given both ways it can be read, unless there is only one', () => {
  assert.deepEqual(at('next Friday'), { text: 'Friday 25 December 2026 or Friday 1 January 2027', exact: false })
  assert.deepEqual(at('next Monday'), { text: 'Monday 28 December 2026', exact: true })
  assert.deepEqual(at('next Friday', '2026-12-27'), { text: 'Friday 1 January 2027', exact: true }) // sent on a Sunday
})

test('weeks, weekends, months and years are periods, never one day', () => {
  assert.deepEqual(at('this week'), { text: 'Monday 21 December 2026 to Sunday 27 December 2026', exact: false })
  assert.deepEqual(at('next week'), { text: 'Monday 28 December 2026 to Sunday 3 January 2027', exact: false })
  assert.deepEqual(at('this weekend'), { text: 'Saturday 26 December 2026 to Sunday 27 December 2026', exact: false })
  assert.deepEqual(at('next weekend'), { text: 'Saturday 2 January 2027 to Sunday 3 January 2027', exact: false })
  assert.deepEqual(at('next month'), { text: 'January 2027', exact: false })
  assert.deepEqual(at('next year'), { text: '2027', exact: false })
})

test('the end of the month and year are one day; the end of the week is the working week', () => {
  assert.deepEqual(at('end of the month'), { text: 'Thursday 31 December 2026', exact: true })
  assert.deepEqual(at('the end of next month'), { text: 'Sunday 31 January 2027', exact: true })
  assert.deepEqual(at('end of the year'), { text: 'Thursday 31 December 2026', exact: true })
  assert.deepEqual(at('end of the week'), { text: 'Friday 25 December 2026 (end of the working week)', exact: false })
  assert.equal(at('end of the week', '2026-12-26')?.text, 'Saturday 26 December 2026 (end of the working week)') // sent on a Saturday: not in the past
})

test('this weekend, when sent on the weekend itself', () => {
  assert.equal(at('this weekend', '2026-12-26')?.text, 'Saturday 26 December 2026 to Sunday 27 December 2026')
  assert.equal(at('this weekend', '2026-12-27')?.text, 'Saturday 26 December 2026 to Sunday 27 December 2026')
})

test('nothing is guessed for other words, or for a day that is not a real day', () => {
  assert.equal(at('soon'), null)
  assert.equal(at('by 14 March'), null)
  assert.equal(at('tomorrow', 'not a day'), null)
  assert.equal(at('tomorrow', '2026-02-30'), null)
  assert.equal(at('tomorrow', ''), null)
})

test('capitals and spacing in the client\'s words do not matter', () => {
  assert.equal(at('  By   FRIDAY ')?.text, 'Friday 25 December 2026')
})

test('the default "sent on" day is the day the request was analysed', () => {
  const found = (iso: string): any => ({ history: [{ kind: 'found', at: iso }] })
  const later = (iso: string): any => ({ history: [{ kind: 'asked', at: iso }, { kind: 'found', at: '2026-12-22T09:00:00.000Z' }] })
  assert.equal(analysedDay({ items: [found('2026-12-22T09:00:00.000Z')] }), analysedDay({ items: [later('2026-12-25T09:00:00.000Z')] }))
  assert.match(analysedDay({ items: [] }), /^\d{4}-\d{2}-\d{2}$/)
})

// --- turning a relative day into a fact --------------------------------------------------------------

const FROM = 'Tuesday 22 December 2026'

test('the date, and the day it was counted from, are written into the summary right after the client\'s words', () => {
  const day = 'Thursday 24 December 2026'
  const counted = `(counted from the message date, ${FROM})`
  assert.equal(
    describeDate('The website must be live the day after tomorrow, because the bakery opens that Thursday.', 'day after tomorrow', day, FROM),
    `The website must be live the day after tomorrow, which is ${day} ${counted}, because the bakery opens that Thursday.`,
  )
  assert.equal(describeDate('Live the day after tomorrow.', 'day after tomorrow', day, FROM), `Live the day after tomorrow, which is ${day} ${counted}.`)
  assert.equal(describeDate('Live the day after tomorrow', 'day after tomorrow', day, FROM), `Live the day after tomorrow, which is ${day} ${counted}.`)
  assert.equal(describeDate('Live the day after tomorrow for the opening.', 'day after tomorrow', day, FROM), `Live the day after tomorrow (${day}, counted from the message date, ${FROM}) for the opening.`)
})

test('when the summary does not use the client\'s words, or there is no summary, the date is still stated', () => {
  assert.equal(describeDate('Wants it very soon.', 'by Friday', 'Friday 25 December 2026', FROM), `Wants it very soon (“by Friday” is Friday 25 December 2026, counted from the message date, ${FROM}).`)
  assert.equal(describeDate(null, 'tomorrow', 'Wednesday 23 December 2026', FROM), `“tomorrow” is Wednesday 23 December 2026 (counted from the message date, ${FROM}).`)
  assert.equal(describeDate('Live BY FRIDAY please.', 'by friday', 'Friday 25 December 2026', FROM), `Live BY FRIDAY (Friday 25 December 2026, counted from the message date, ${FROM}) please.`)
})

const item = (extra: any = {}): any => ({
  field: 'deadline', field_label: 'Deadline', label: 'unclear', priority: 'critical', evidence: [], history: [],
  summary: 'The website must be live the day after tomorrow, because the bakery opens that Thursday.',
  ambiguity: 'The client gave a day relative to when they wrote (“day after tomorrow”), not a calendar date.',
  question: 'You wrote “day after tomorrow”. Which date is that?', relative_dates: ['day after tomorrow'], ...extra,
})
const brief = (items: any[], vague: any[] = []): any => ({ template_id: 'general', completeness: { settled: 0, total: items.length }, items, vague_terms: vague, contradictions: [] })
const date = (id: string, quotes: string[], extra: any = {}): any => ({
  id, term: 'the day after tomorrow', category: 'date', question: 'You wrote “x”. Which date is that?', covered_by: null,
  spans: quotes.map((q, i) => ({ quote: q, start: i * 10, end: i * 10 + q.length, score: 100 })), ...extra,
})

test('a deadline held back only for being relative is confirmed once the message date makes it one day', () => {
  const out = applyDates(brief([item()]), SENT)
  const [deadline] = out.items
  assert.equal(deadline.label, 'confirmed')
  assert.equal(deadline.summary, 'The website must be live the day after tomorrow, which is Thursday 24 December 2026 (counted from the message date, Tuesday 22 December 2026), because the bakery opens that Thursday.')
  assert.equal(deadline.ambiguity, null)
  assert.equal(deadline.question, null)
})

test('correcting the message date moves the date, and the settled count follows', () => {
  const earlier = applyDates(brief([item()]), '2026-12-17')
  assert.match(earlier.items[0].summary!, /which is Saturday 19 December 2026 \(counted from the message date, Thursday 17 December 2026\)/)
  assert.equal(applyEdits(earlier, {}, []).completeness.settled, 1)
  assert.equal(applyEdits(brief([item()]), {}, []).completeness.settled, 0)
})

test('a relative day that could mean more than one stays open and keeps asking', () => {
  for (const words of [['next week'], ['next Friday'], ['in a few days'], ['tomorrow', 'next week']]) {
    const out = applyDates(brief([item({ relative_dates: words })]), SENT)
    assert.equal(out.items[0].label, 'unclear', words.join(' + '))
    assert.ok(out.items[0].question)
  }
})

test('only a decision that was held for being relative is touched', () => {
  const settled = item({ label: 'confirmed', relative_dates: [] })
  const other = item({ field: 'budget', relative_dates: undefined })
  const out = applyDates(brief([settled, other]), SENT)
  assert.deepEqual(out.items, [settled, other])
  assert.equal(applyDates(brief([item()]), 'not a day').items[0].label, 'unclear')
})

test('a flag for a day that is certain stops asking; others keep asking', () => {
  const out = applyDates(brief([], [date('a', ['day after tomorrow']), date('b', ['by Friday', 'next Friday']), date('c', ['next week']), date('d', ['soon'], { category: 'time' })]), SENT)
  const [a, b, c, d] = out.vague_terms!
  assert.deepEqual([a.question, a.resolved], [null, true])
  assert.ok(b.question && !b.resolved, 'one of its phrases could mean two days')
  assert.ok(c.question && !c.resolved)
  assert.ok(d.question && !d.resolved, 'only dates are worked out')
})

test('the message date is the one the user chose, or else the day it was analysed', () => {
  const analysed: any = { items: [{ history: [{ kind: 'found', at: '2026-12-22T09:00:00.000Z' }] }] }
  assert.equal(sentOnOf(analysed, {}), analysedDay(analysed))
  assert.equal(sentOnOf(analysed, { 'meta:sent_on': { day: '2026-12-17' } }), '2026-12-17')
  assert.equal(sentOnOf(analysed, { 'meta:sent_on': { day: 'garbage' } }), analysedDay(analysed))
})

test('progress and status in the saved list count a deadline that was worked out', () => {
  const edits = { 'meta:sent_on': { day: SENT } } as any
  const a = brief([item()])
  assert.deepEqual(summarise(a, edits, [], []).progress, { settled: 1, total: 1 })
  assert.equal(summarise(a, edits, [], []).status.kind, 'settled')
})

test('longDay writes a day out, and leaves anything else alone', () => {
  assert.equal(longDay('2026-12-22'), 'Tuesday 22 December 2026')
  assert.equal(longDay('nope'), 'nope')
})
