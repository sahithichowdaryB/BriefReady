import assert from 'node:assert/strict'
import test from 'node:test'
import { buildEmail } from '../src/lib/email.ts'
import { countProblems, kindOf } from '../src/lib/problems.ts'
import { preparedResult } from '../src/lib/samples.ts'
import { distinctTitle, distinctTitles } from '../src/lib/titles.ts'

test('a repeated name is numbered, whatever its case', () => {
  assert.equal(distinctTitle('Bakery website', []), 'Bakery website')
  assert.equal(distinctTitle('Bakery website', ['bakery website', 'Bakery website (2)']), 'Bakery website (3)')
})

test('in a list the oldest keeps the plain name', () => {
  const rows = [
    { title: 'Yoga website', created_at: '2026-12-02' },
    { title: 'Yoga website', created_at: '2026-12-01' },
  ]
  assert.deepEqual(distinctTitles(rows), ['Yoga website (2)', 'Yoga website'])
})

test('the email calls the project by its short name', () => {
  const email = buildEmail(preparedResult('clear'))!
  assert.equal(email.subject, `Quick questions about your ${preparedResult('clear').topic}`)
  assert.ok(preparedResult('clear').topic!.split(' ').length <= 5)
})

test('conflicts and risks are counted apart, and an old rule finding reads as a risk', () => {
  assert.equal(kindOf({ source: 'rule' }), 'risk')
  assert.equal(countProblems([{ source: 'model', kind: 'conflict' }, { source: 'model', kind: 'risk' }, { source: 'rule' }]), '1 conflict and 2 risks')
  assert.equal(countProblems([]), '')
})
