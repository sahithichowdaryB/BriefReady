import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { buildExport } from '../src/lib/export.ts'
import { buildPdfData, checkLayout } from '../src/lib/pdfData.ts'
import { render } from '../src/lib/mustache.ts'
import { currentSeed, LAYOUT_FILE, renderSeed, SQL_FILE } from '../scripts/seed-layout.mjs'

const when = new Date('2026-12-20T10:00:00Z')
const quote = (t: string) => ({ quote: t, start: 0, end: t.length, score: 100 })
const item = (field: string, label: string, extra: Record<string, unknown> = {}): any => ({
  field, field_label: field, label, summary: null, evidence: [], ambiguity: null, question: null,
  priority: 'important', settled_at: null, history: [], edited: false, addedByYou: false, ...extra,
})
const view = (items: any[]): any => ({
  project_type: 'booking site', objective: 'Online bookings.', template_id: 'web_application', template_name: 'Web application',
  client_name: null, completeness: { settled: items.filter((i) => i.label === 'confirmed').length, total: items.length }, items,
})
const items = () => [
  item('Existing system', 'confirmed', { summary: 'A paper diary.', evidence: [quote('a paper book')] }),
  item('Budget', 'confirmed', { summary: 'About 3000', evidence: [], addedByYou: true }),
  item('Reminders', 'confirmed', { summary: 'Wants SMS', evidence: [quote('some reminders')], edited: true }),
  item('Project type', 'unclear', { summary: 'Something online', evidence: [quote('something online')], ambiguity: 'Site or app?', question: 'Site or app?', priority: 'critical' }),
  item('Deadline', 'missing', { question: 'By when?' }),
  item('Hosting', 'missing', { question: null, priority: 'optional' }),
]
const data = (author: string | null = 'Ana') => buildPdfData(buildExport(view(items()), 'Line one\nLine two', { includeSource: true, date: when }), author)

test('the data has the lists, the flags and the numbers a layout needs', () => {
  const d = data()
  assert.equal(d.title, 'Booking site')
  assert.equal(d.author, 'Ana')
  assert.equal(d.date, '20 December 2026')
  assert.equal(d.settled, 3)
  assert.equal(d.percent, 50)
  assert.deepEqual(d.confirmed.map((i) => i.label), ['Existing system', 'Budget', 'Reminders'])
  assert.deepEqual([d.hasNeeded, d.hasHelpful, d.hasNotAsked, d.hasOpen], [true, true, true, true])
  assert.equal(d.sourceText, 'Line one\nLine two')
})

test('addedByYou and editedByYou are separate, and an added item is not also "edited"', () => {
  const [seen, added, edited] = data().confirmed
  assert.deepEqual([seen.addedByYou, seen.editedByYou], [false, false])
  assert.deepEqual([added.addedByYou, added.editedByYou], [true, false])
  assert.deepEqual([edited.addedByYou, edited.editedByYou], [false, true])
})

test('flags are false and the source empty when there is nothing to show', () => {
  const d = buildPdfData(buildExport(view([item('Budget', 'confirmed', { summary: 'x', evidence: [quote('y')] })]), 'text', { includeSource: false, date: when }), null)
  assert.deepEqual([d.hasNeeded, d.hasHelpful, d.hasNotAsked, d.hasOpen], [false, false, false, false])
  assert.equal(d.sourceText, '')
  assert.equal(d.author, '')
})

// --- the built-in layout ----------------------------------------------------------------------

const DEFAULT = readFileSync(LAYOUT_FILE, 'utf8')

test('the built-in layout is valid and uses only known placeholders', () => {
  assert.deepEqual(checkLayout(DEFAULT), { error: null, unknown: [] })
})

test('the built-in layout shows the checklist, the open items and the client\'s words', () => {
  const html = render(DEFAULT, data())
  assert.match(html, /<h1>Booking site<\/h1>/)
  assert.match(html, /prepared by Ana/)
  assert.match(html, /<strong>Existing system<\/strong>: A paper diary\./)
  assert.match(html, /Client wrote: “a paper book”/)
  assert.match(html, /Added by you\./)
  assert.match(html, /Edited by you: the wording above/)
  assert.match(html, /Needed before quoting/)
  assert.match(html, /Ask: Site or app\?/)
  assert.match(html, /Helpful to know/)
  assert.match(html, /Not being asked/)
  assert.match(html, /<p class="source">Line one\nLine two<\/p>/)
  assert.doesNotMatch(html, /\{\{/)
})

test('the built-in layout leaves out what is empty', () => {
  const none = buildPdfData(buildExport(view([item('Budget', 'missing', { question: 'Budget?' })]), '', { includeSource: false, date: when }), null)
  const html = render(DEFAULT, none)
  assert.match(html, /Nothing has been confirmed yet\./)
  assert.doesNotMatch(html, /prepared by|Not being asked|The client’s request/)
  const all = buildPdfData(buildExport(view([item('Budget', 'confirmed', { summary: 'x', evidence: [quote('y')] })]), '', { includeSource: false, date: when }), null)
  assert.match(render(DEFAULT, all), /Every decision is settled\./)
})

test('text from the client cannot inject HTML through the built-in layout', () => {
  const nasty = view([item('Budget', 'confirmed', { summary: '<img src=x onerror=alert(1)>', evidence: [quote('"><script>alert(2)</script>')] })])
  const html = render(DEFAULT, buildPdfData(buildExport(nasty, '<b>bold</b>', { includeSource: true, date: when }), '<i>me</i>'))
  assert.doesNotMatch(html, /<img src=x|<script>alert|<b>bold|<i>me/)
  assert.match(html, /&lt;img src=x onerror=alert\(1\)&gt;/)
})

// --- checkLayout -----------------------------------------------------------------------------------

test('checkLayout names placeholders it does not know', () => {
  assert.deepEqual(checkLayout('{{title}} {{colour}} {{#confirmed}}{{label}}{{nope}}{{/confirmed}}'), { error: null, unknown: ['colour', 'nope'] })
})

test('checkLayout explains a broken layout in words', () => {
  assert.match(checkLayout('{{#confirmed}}never closed').error ?? '', /never closed/)
  assert.match(checkLayout('{{{raw}}}').error ?? '', /not allowed/)
})

// --- the SQL seed --------------------------------------------------------------------------------------

test('supabase/pdf_templates.sql holds the same layout as the file', () => {
  assert.equal(currentSeed(readFileSync(SQL_FILE, 'utf8')), renderSeed(DEFAULT), 'run `npm run seed:layout` in frontend/')
})

test('a layout that would end the SQL quote is refused', () => {
  assert.throws(() => renderSeed('<p>$html$</p>'), /must not contain/)
})

test('later requests from kept scope checks are printed apart from what is confirmed, with the date and the client’s words', () => {
  const agreed = view([item('Budget', 'confirmed', { summary: 'Up to 3000', evidence: [quote('up to 3000')] })])
  const flag = (kind: string, summary: string, words: string, related_field: string | null) => ({ kind, summary, evidence: [quote(words)], related_field })
  const check = (flags: unknown[]) => [{ id: 'a', at: '2027-01-06T10:00:00Z', received_on: '2027-01-05', text: 'x', flags }] as any
  const page = (scopeChecks?: any) => render(DEFAULT, buildPdfData(buildExport(agreed, '', { includeSource: false, date: when, scopeChecks }), null))

  const html = page(check([
    flag('outside', 'Wants a phone app', 'could we also have an app', null),
    flag('changes', 'Budget is now 2000', 'we can only do 2000', agreed.items[0].field),
  ]))
  const confirmed = html.slice(html.indexOf('Confirmed requirements'), html.indexOf('Still to settle'))
  const extras = html.slice(html.indexOf('Requested after the brief was agreed'))
  assert.ok(!confirmed.includes('phone app') && !confirmed.includes('2000'))
  assert.match(extras, /Wants a phone app<\/strong> <span class="status">\(Beyond the agreement\)/)
  assert.match(extras, /\(Changes something agreed: Budget\)/)
  assert.match(extras, /Client wrote on 5 January 2027: “could we also have an app”/)

  // Nothing kept, or a kept check that flagged nothing: no empty section.
  assert.ok(!page().includes('Requested after'))
  assert.ok(!page(check([])).includes('Requested after'))
})
