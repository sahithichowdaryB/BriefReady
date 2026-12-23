import assert from 'node:assert/strict'
import test from 'node:test'
import { statusOf, summarise, tally } from '../src/lib/status.ts'

const ask = (sent_on: string): any => ({ id: sent_on, at: sent_on + 'T10:00:00.000Z', sent_on, fields: ['budget'] })
const reply = (received_on: string): any => ({ id: received_on, at: received_on + 'T10:00:00.000Z', received_on, text: 'x', answers: [] })
const p = (settled: number, total = 11) => ({ settled, total })

test('nothing recorded yet: not asked', () => {
  const s = statusOf(p(2), [], [])
  assert.equal(s.kind, 'new')
  assert.equal(s.label, 'Not asked yet')
  assert.match(s.detail, /9 still open/)
})

test('asked and no reply: waiting, with the day you asked', () => {
  const s = statusOf(p(2), [ask('2026-12-18')], [])
  assert.equal(s.kind, 'waiting')
  assert.match(s.detail, /You asked 18 December 2026\. 9 still open/)
})

test('a reply after the ask: reply received, with its day', () => {
  const s = statusOf(p(4), [ask('2026-12-18')], [reply('2026-12-20')])
  assert.equal(s.kind, 'replied')
  assert.match(s.detail, /Client replied 20 December 2026\. 7 still open/)
})

test('asking again after a reply puts it back to waiting', () => {
  assert.equal(statusOf(p(4), [ask('2026-12-18'), ask('2026-12-22')], [reply('2026-12-20')]).kind, 'waiting')
})

test('a reply on the day of the ask counts as the answer', () => {
  assert.equal(statusOf(p(4), [ask('2026-12-20')], [reply('2026-12-20')]).kind, 'replied')
})

test('a reply with no recorded ask still counts as a reply', () => {
  assert.equal(statusOf(p(4), [], [reply('2026-12-20')]).kind, 'replied')
})

test('the latest day wins, whatever order they were entered in', () => {
  assert.equal(statusOf(p(4), [ask('2026-12-22'), ask('2026-12-01')], [reply('2026-12-25'), reply('2026-12-05')]).kind, 'replied')
})

test('everything settled beats the rest', () => {
  const s = statusOf(p(11), [ask('2026-12-18')], [])
  assert.equal(s.kind, 'settled')
  assert.equal(s.label, 'All settled')
})

test('an empty brief is not "settled"', () => {
  assert.equal(statusOf(p(0, 0), [], []).kind, 'new')
})

const analysis = (labels: string[]): any => ({
  template_id: 'general', completeness: { settled: labels.filter((l) => l === 'confirmed').length, total: labels.length },
  items: labels.map((label, i) => ({ field: 'f' + i, field_label: 'F' + i, label, priority: 'important', summary: null, evidence: [], ambiguity: null, question: null, history: [] })),
})

test('summarise counts what replies and edits settle, not just the original analysis', () => {
  const a = analysis(['confirmed', 'missing', 'missing'])
  assert.deepEqual(summarise(a, {}, [], []).progress, { settled: 1, total: 3 })
  const edits = { f1: { label: 'confirmed', summary: 'by phone' } }
  assert.deepEqual(summarise(a, edits as any, [], []).progress, { settled: 2, total: 3 })
  const settledAll = { f1: { label: 'confirmed', summary: 'a' }, f2: { label: 'confirmed', summary: 'b' } }
  assert.equal(summarise(a, settledAll as any, [], [ask('2026-12-18')]).status.kind, 'settled')
})

test('the tiles count each state, and a brief that could not be read only counts in the total', () => {
  assert.deepEqual(tally(['new', 'waiting', 'waiting', 'replied', 'settled', null]), { new: 1, waiting: 2, replied: 1, settled: 1, total: 6 })
  assert.deepEqual(tally([]), { new: 0, waiting: 0, replied: 0, settled: 0, total: 0 })
})
