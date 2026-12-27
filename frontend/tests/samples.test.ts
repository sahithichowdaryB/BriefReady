import assert from 'node:assert/strict'
import test from 'node:test'
import { redact } from '../src/lib/redact.ts'
import { preparedResult, sampleFor, SAMPLES, SEED } from '../src/lib/samples.ts'

test('three samples and a seed, none of which redaction would change', () => {
  assert.equal(SAMPLES.length, 3)
  for (const s of [...SAMPLES, SEED]) assert.equal(redact(s.text).text, s.text, s.id)
})

test('every quote in a prepared result is word for word where its offsets say', () => {
  for (const s of [...SAMPLES, SEED]) {
    const result = preparedResult(s.id)
    const spans = [...result.items.flatMap((i) => i.evidence), ...result.contradictions.flatMap((c) => c.evidence)]
    assert.ok(spans.length > 0, s.id)
    for (const e of spans) assert.equal(s.text.slice(e.start, e.end), e.quote, s.id)
  }
})

test('the contradicting sample really has a conflict, and the clear one is the most settled', () => {
  assert.ok(preparedResult('conflict').contradictions.length > 0)
  assert.ok(preparedResult('clear').completeness.settled > preparedResult('vague').completeness.settled)
})

test('a prepared result is dated when it is used, and only an unchanged sample counts as one', () => {
  const now = '2026-12-27T10:00:00.000Z'
  assert.equal(preparedResult('clear', now).items[0].history[0].at, now)
  assert.equal(SAMPLES[0].id, 'conflict') // the one already filled in
  assert.equal(sampleFor(SAMPLES[2].text + '\n')?.id, 'vague')
  assert.equal(sampleFor('something else'), null)
})
