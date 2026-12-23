import assert from 'node:assert/strict'
import { test } from 'node:test'
import { randomHex } from '../src/lib/random.ts'

test('randomHex makes lowercase hex of the requested length', () => {
  assert.match(randomHex(16), /^[0-9a-f]{32}$/)
  assert.match(randomHex(8), /^[0-9a-f]{16}$/)
})

test('randomHex does not repeat', () => {
  assert.equal(new Set(Array.from({ length: 500 }, () => randomHex(16))).size, 500)
})

test('randomHex does not need crypto.randomUUID (missing on non-secure pages)', () => {
  const original = crypto.randomUUID
  // @ts-expect-error simulating a page where the secure-context-only function is absent
  crypto.randomUUID = undefined
  try {
    assert.match(randomHex(16), /^[0-9a-f]{32}$/)
  } finally {
    crypto.randomUUID = original
  }
})
