import assert from 'node:assert/strict'
import test from 'node:test'
import { cleanFacts, shuffle } from '../src/lib/funFacts.ts'

test('facts are trimmed, and empty, repeated or odd rows are dropped', () => {
  assert.deepEqual(cleanFacts([{ fact: '  One. ' }, { fact: 'One.' }, { fact: '   ' }, { fact: 3 }, {}, { fact: 'Two.' }]), ['One.', 'Two.'])
})

test('shuffle keeps every fact exactly once and leaves the input alone', () => {
  const input = ['a', 'b', 'c', 'd', 'e']
  const out = shuffle(input)
  assert.deepEqual([...out].sort(), input)
  assert.deepEqual(input, ['a', 'b', 'c', 'd', 'e'])
})

test('shuffle is driven by the random source', () => {
  assert.deepEqual(shuffle(['a', 'b', 'c'], () => 0), ['b', 'c', 'a'])
  assert.deepEqual(shuffle(['a', 'b', 'c'], () => 0.999), ['a', 'b', 'c'])
  assert.deepEqual(shuffle([], () => 0.5), [])
})
