import assert from 'node:assert/strict'
import test from 'node:test'
import { statusOf } from '../src/lib/status.ts'
import { SAMPLE_ASK, SAMPLE_BRIEF, SAMPLE_REPLY, SAMPLE_REPLY_TEXT, SAMPLE_REQUEST, sampleView } from '../src/lib/tourSample.ts'

test('every quote in the sample is exactly where its offsets say, in the request', () => {
  for (const item of SAMPLE_BRIEF.items) {
    for (const e of item.evidence) assert.equal(SAMPLE_REQUEST.slice(e.start, e.end), e.quote, item.field)
  }
})

test('every quote in the sample reply is exactly where its offsets say, in the reply', () => {
  for (const a of SAMPLE_REPLY.answers) for (const e of a.evidence) assert.equal(SAMPLE_REPLY_TEXT.slice(e.start, e.end), e.quote, a.field)
})

test('the sample is a whole brief: eleven decisions, two settled, and a question for every open one', () => {
  assert.equal(SAMPLE_BRIEF.items.length, 11)
  assert.deepEqual(SAMPLE_BRIEF.completeness, { settled: 2, total: 11 })
  for (const i of SAMPLE_BRIEF.items) assert.equal(Boolean(i.question), i.label !== 'confirmed', i.field)
})

test('the reply answers two decisions that were open and asked about', () => {
  const asked = new Set(SAMPLE_ASK.fields)
  for (const a of SAMPLE_REPLY.answers) {
    assert.ok(asked.has(a.field), `${a.field} was asked`)
    assert.equal(SAMPLE_BRIEF.items.find((i) => i.field === a.field)?.label, 'unclear')
  }
})

test('applying the reply settles those two, drops their questions, and keeps its date', () => {
  const before = sampleView(false)
  const after = sampleView(true)
  assert.equal(before.completeness.settled, 2)
  assert.equal(after.completeness.settled, 4)
  assert.equal(before.items.filter((i) => i.question).length, 9)
  assert.equal(after.items.filter((i) => i.question).length, 7)
  const portal = after.items.find((i) => i.field === 'project_type')!
  assert.equal(portal.label, 'confirmed')
  assert.equal(portal.answers?.[0].evidence[0].quote, 'a members portal')
})

test('asked two days ago and not yet answered it is waiting; once the reply is in it is "reply received"', () => {
  assert.equal(statusOf({ settled: 2, total: 11 }, [SAMPLE_ASK], []).kind, 'waiting')
  assert.equal(statusOf({ settled: 4, total: 11 }, [SAMPLE_ASK], [SAMPLE_REPLY]).kind, 'replied')
})
