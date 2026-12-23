import assert from 'node:assert/strict'
import test from 'node:test'
import { covering, pickSpan } from '../src/lib/spans.ts'

// "Home - About - Contact (with contact form)": pages cites the whole list, integrations only the form.
const spans = [
  { start: 0, end: 40, field: 'core_features', label: 'confirmed' },
  { start: 25, end: 40, field: 'integrations', label: 'confirmed' },
]

test('a piece covered by two fields is drawn as the first by default', () => {
  const c = covering(spans, 30, 35)
  assert.equal(c.length, 2)
  assert.equal(pickSpan(c, null)?.field, 'core_features')
})

test('the selected field wins, so all of its words are highlighted', () => {
  assert.equal(pickSpan(covering(spans, 30, 35), 'integrations')?.field, 'integrations')
  // Outside the shared words the selected field covers nothing, and the other field is shown as usual.
  assert.equal(pickSpan(covering(spans, 5, 10), 'integrations')?.field, 'core_features')
})

test('a piece no span covers has no owner', () => {
  assert.equal(pickSpan(covering(spans, 41, 50), 'core_features'), undefined)
})
