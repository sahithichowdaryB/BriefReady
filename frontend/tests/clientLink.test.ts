import assert from 'node:assert/strict'
import test from 'node:test'
import { answersOf, asideAnswers, hideLink, linkQuestions, linkUrl, replyTextOf, sameQuestions, showLink, stateOf, tokenFrom, waitingAnswers } from '../src/lib/clientLink.ts'
import { buildEmail } from '../src/lib/email.ts'
import { applyReplies } from '../src/lib/replies.ts'
import { preparedResult } from '../src/lib/samples.ts'
import { sampleAnswersFor } from '../src/lib/sampleAnswers.ts'
import { SAMPLES, SEED } from '../src/lib/samples.ts'
import { redact } from '../src/lib/redact.ts'
import { statusOf } from '../src/lib/status.ts'

const TOKEN = 'ab'.repeat(32)
const now = new Date('2026-12-28T12:00:00Z')
const link = (over: object = {}): any => ({
  id: 'l1', brief_id: 'b1', token: TOKEN, topic: 'bakery website',
  questions: [{ id: 'budget', question: 'What is your budget?' }, { id: 'deadline', question: 'When is it needed?' }],
  created_at: '2026-12-27T10:00:00Z', expires_at: '2027-01-10T10:00:00Z', closed_at: null, answers: null, answered_at: null, handled_at: null, ...over,
})
const answered = (over: object = {}) => link({ answers: { budget: ' About 900 euros ' }, answered_at: '2026-12-28T09:00:00Z', ...over })

test('a link asks exactly what the email asks, in the same order', () => {
  const brief = preparedResult('clear')
  const questions = linkQuestions(brief)
  assert.ok(questions.length > 0)
  const body = buildEmail(brief)!.body
  questions.forEach((q, n) => assert.ok(body.includes(`${n + 1}. ${q.question}`), q.question))
  assert.equal(new Set(questions.map((q) => q.id)).size, questions.length)
  assert.ok(sameQuestions(questions, linkQuestions(brief)) && !sameQuestions(questions, questions.slice(1)))
})

test('the token round-trips through the address, and anything else is refused', () => {
  assert.equal(tokenFrom(new URL(linkUrl('http://x.test', TOKEN)).hash), TOKEN)
  for (const bad of ['', '#', '#abc', `#${TOKEN}0`, `#${'z'.repeat(64)}`]) assert.equal(tokenFrom(bad), null)
})

test('the state of a link', () => {
  assert.equal(stateOf(link(), now), 'open')
  assert.equal(stateOf(link({ expires_at: '2026-12-28T11:59:00Z' }), now), 'expired')
  assert.equal(stateOf(link({ closed_at: '2026-12-28T00:00:00Z' }), now), 'closed')
  assert.equal(stateOf(answered({ expires_at: '2026-12-28T10:00:00Z' }), now), 'answered')
})

test('answers wait until they are applied or put aside, and wait again if the reply is removed', () => {
  assert.equal(waitingAnswers([link(), answered()], []).length, 1)
  assert.equal(waitingAnswers([answered()], [{ id: 'r', at: '', text: '', answers: [], link_id: 'l1' }]).length, 0)
  const aside = answered({ handled_at: '2026-12-28T10:00:00Z' })
  assert.equal(waitingAnswers([aside], []).length, 0)
  assert.equal(asideAnswers([link(), answered(), aside], []).length, 1) // put aside is never lost
})

test('the reply text carries the answers, leaves out blanks and names our own lines', () => {
  const { text, ours } = replyTextOf(answered())
  assert.equal(text, 'You asked: What is your budget?\nAbout 900 euros')
  assert.deepEqual(ours, ['You asked: What is your budget?'])
  assert.deepEqual(answersOf(answered()).map((a) => a.answer), ['About 900 euros', null])
})

test('contact details that reached the database are still removed before the model sees them', () => {
  assert.doesNotMatch(replyTextOf(answered({ answers: { budget: 'Ask sam@example.com' } })).text, /sam@/)
})

test('the email offers the page only when there is an open link', () => {
  const brief = preparedResult('clear')
  const url = linkUrl('http://x.test', TOKEN)
  assert.ok(buildEmail(brief, url)!.body.includes(url))
  assert.doesNotMatch(buildEmail(brief)!.body, /no account needed/)
})

test('rewording never sends the link, and never loses it', () => {
  const url = linkUrl('http://x.test', TOKEN)
  const hidden = hideLink(`Answer here:\n${url}`, url)
  assert.ok(!hidden.includes(TOKEN))
  assert.equal(showLink(hidden, url, true), `Answer here:\n${url}`)
  assert.ok(showLink('A rewrite that dropped it', url, true).endsWith(url))
  assert.equal(showLink('The link was not in it', url, false), 'The link was not in it')
})

test('answers through a link make the status Reply received, whenever you last asked', () => {
  const asked: any = [{ id: 'a', at: '', sent_on: '2026-12-29', fields: [] }]
  const s = statusOf({ settled: 2, total: 11 }, asked, [], '2026-12-28')
  assert.equal(s.kind, 'replied')
  assert.match(s.detail, /answered your link 28 December 2026/)
  assert.equal(statusOf({ settled: 2, total: 11 }, asked, []).kind, 'waiting')
})

test('an applied answer from a link settles the decision like any reply', () => {
  const brief = preparedResult('vague')
  const open = brief.items.find((i) => i.label !== 'confirmed')!
  const reply: any = { id: 'r', at: '2026-12-28T10:00:00Z', received_on: '2026-12-28', text: 'x', link_id: 'l1', answers: [{ field: open.field, label: 'confirmed', summary: 's', evidence: [], ambiguity: null }] }
  assert.equal(applyReplies(brief, [reply]).items.find((i) => i.field === open.field)!.label, 'confirmed')
})

test('every sample brief has sample answers for its client page, with nothing to redact', () => {
  for (const s of [...SAMPLES, SEED]) {
    const questions = linkQuestions(preparedResult(s.id))
    const answers = Object.values(sampleAnswersFor(questions))
    // One request leaves a single question open, so what counts is the share that is answered.
    assert.ok(answers.length >= 1 && answers.length >= questions.length / 2, `${s.id}: ${answers.length} of ${questions.length}`)
    for (const a of answers) assert.equal(redact(a).text, a)
  }
})
