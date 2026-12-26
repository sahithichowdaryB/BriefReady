import assert from 'node:assert/strict'
import { test } from 'node:test'
import { applyEdits } from '../src/lib/edits.ts'
import { buildTimeline } from '../src/lib/history.ts'
import { agreedOf, flagLine, scopeChecksOf, scopeKey } from '../src/lib/scope.ts'

const item = (field: string, label: string, summary: string | null = null): any => ({
  field, field_label: field[0].toUpperCase() + field.slice(1), label, summary, evidence: [], ambiguity: null, question: null,
  priority: 'important', settled_at: null, history: [{ at: '2026-12-20T10:00:00.000Z', kind: 'found', source: 'initial request', evidence: null }],
})
const flag = (kind: 'outside' | 'changes', summary: string, quote: string, related_field: string | null = null): any => ({
  kind, summary, related_field, evidence: [{ quote, start: 10, end: 10 + quote.length, score: 100 }],
})
const check = (id: string, received_on: string, flags: any[] = [], at = '2026-12-24T09:00:00.000Z'): any => ({ id, at, received_on, text: 'message', flags })

test('what was agreed is the confirmed items, in their own words', () => {
  const agreed = agreedOf([item('deadline', 'confirmed', ' Live by 14 June '), item('budget', 'missing'), item('hosting', 'confirmed'), item('tone', 'unclear', 'Friendly')])
  assert.deepEqual(agreed, [
    { field: 'deadline', summary: 'Live by 14 June' },
    { field: 'hosting', summary: 'Hosting' }, // no summary: the field's name stands in
  ])
})

test('kept checks come back oldest message first, and other edits are ignored', () => {
  const edits: any = {
    [scopeKey('b')]: { scope: check('b', '2026-12-28') },
    [scopeKey('a')]: { scope: check('a', '2026-12-22') },
    budget: { skipQuestion: true },
    'meta:sent_on': { day: '2026-12-20' },
  }
  assert.deepEqual(scopeChecksOf(edits).map((c) => c.id), ['a', 'b'])
})

test('a kept check does not disturb the brief or its edits', () => {
  const brief: any = {
    project_type: 'site', objective: '', template_id: 'general', template_name: 'General', client_name: null,
    completeness: { settled: 1, total: 2 }, items: [item('deadline', 'confirmed'), item('budget', 'missing')],
  }
  const view = applyEdits(brief, { [scopeKey('a')]: { scope: check('a', '2026-12-22') } }, [])
  assert.equal(view.completeness.settled, 1)
  assert.deepEqual(view.items.map((i) => i.edited), [false, false])
})

test('a flag reads as a line, naming what a change alters', () => {
  const labelOf = (f: string) => ({ deadline: 'Deadline' })[f as 'deadline'] ?? f
  assert.equal(flagLine(flag('outside', 'An online shop', 'add a shop'), labelOf), 'Beyond the agreement: An online shop')
  assert.equal(flagLine(flag('changes', 'Launch on 1 July', 'move it', 'deadline'), labelOf), 'Changes Deadline: Launch on 1 July')
})

test('a kept check is an entry in the brief\u2019s story, on the day the client wrote it', () => {
  const analysis: any = {
    project_type: 'site', objective: '', template_id: 'general', template_name: 'General', client_name: null,
    completeness: { settled: 1, total: 1 }, items: [item('deadline', 'confirmed')],
  }
  const edits: any = {
    [scopeKey('a')]: { scope: check('a', '2026-12-28', [flag('outside', 'An online shop', 'add an online shop'), flag('changes', 'Launch on 1 July', 'move the launch', 'deadline')]) },
    [scopeKey('n')]: { scope: check('n', '2026-12-30') },
  }
  const events = buildTimeline({ analysis, current: analysis, replies: [], asks: [], edits }).filter((e) => e.kind === 'scope')
  assert.equal(events.length, 2)
  assert.equal(events[0].title, 'A new message was checked: 2 requests go beyond the agreement')
  assert.deepEqual(events[0].lines, ['Beyond the agreement: An online shop', 'Changes Deadline: Launch on 1 July'])
  assert.deepEqual(events[0].quotes, ['add an online shop', 'move the launch'])
  assert.equal(events[1].title, 'A new message was checked: nothing beyond the agreement')
})
