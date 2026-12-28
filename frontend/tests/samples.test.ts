import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import test from 'node:test'
import { redact } from '../src/lib/redact.ts'
import { followUpsFor, preparedResult, RECORDING, sampleFor, SAMPLES, SEED } from '../src/lib/samples.ts'

test('four samples and a seed, each with what redaction leaves of it', () => {
  assert.equal(SAMPLES.length, 4)
  for (const s of [...SAMPLES, SEED]) assert.equal(redact(s.text).text, s.redacted ?? s.text, s.id)
})

test('every quote in a prepared result is word for word where its offsets say', () => {
  for (const s of [...SAMPLES, SEED]) {
    const result = preparedResult(s.id)
    const spans = [...result.items.flatMap((i) => i.evidence), ...result.contradictions.flatMap((c) => c.evidence)]
    assert.ok(spans.length > 0, s.id)
    for (const e of spans) assert.equal((s.redacted ?? s.text).slice(e.start, e.end), e.quote, s.id)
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

test('every sample, the example brief and any other request have replies and messages to try', () => {
  for (const s of [...SAMPLES, SEED]) {
    const own = followUpsFor(s.redacted ?? s.text)
    assert.notEqual(own, followUpsFor('something else'), s.id)
  }
  for (const text of ['something else', ...[...SAMPLES, SEED].map((s) => s.text)]) {
    const { replies, messages } = followUpsFor(text)
    assert.ok(replies.length > 0 && messages.length > 0)
    for (const t of [...replies, ...messages]) assert.equal(redact(t.text).text, t.text)
  }
})

test('the sample recording is served with the app', () => {
  assert.ok(existsSync(new URL(`../public${RECORDING.file}`, import.meta.url)))
  assert.ok(RECORDING.transcript.length > 50)
})
