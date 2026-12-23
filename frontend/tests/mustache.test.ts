import assert from 'node:assert/strict'
import { test } from 'node:test'
import { escapeHtml, parse, placeholdersIn, render, TemplateError } from '../src/lib/mustache.ts'

test('values are filled in and HTML-escaped', () => {
  assert.equal(render('<h1>{{title}}</h1>', { title: 'A & B <script>"x"</script>' }), '<h1>A &amp; B &lt;script&gt;&quot;x&quot;&lt;/script&gt;</h1>')
  assert.equal(escapeHtml(`'`), '&#39;')
})

test('numbers and booleans print, lists and objects print nothing, missing values print nothing', () => {
  assert.equal(render('{{n}}|{{b}}|{{list}}|{{obj}}|{{nope}}|{{nul}}', { n: 4, b: true, list: [1], obj: { a: 1 }, nul: null }), '4|true||||')
})

test('placeholders cannot reach inherited properties or functions', () => {
  assert.equal(render('[{{constructor}}][{{__proto__}}][{{toString}}]', { x: 1 }), '[][][]')
  assert.equal(render('{{a.constructor}}{{a.__proto__}}', { a: { b: 1 } }), '')
})

test('a section repeats for each item and sees the outer values too', () => {
  const out = render('{{#items}}<li>{{label}} ({{prefix}})</li>{{/items}}', { prefix: 'P', items: [{ label: 'a' }, { label: 'b' }] })
  assert.equal(out, '<li>a (P)</li><li>b (P)</li>')
})

test('{{.}} is the current item of a list of text', () => {
  assert.equal(render('{{#q}}“{{.}}” {{/q}}', { q: ['one', 'two <b>'] }), '“one” “two &lt;b&gt;” ')
})

test('a section on a set value shows once; on an empty one it is skipped', () => {
  assert.equal(render('{{#name}}Hi {{name}}{{/name}}', { name: 'Tom' }), 'Hi Tom')
  assert.equal(render('{{#name}}Hi{{/name}}', { name: '' }), '')
  assert.equal(render('{{#list}}x{{/list}}', { list: [] }), '')
  assert.equal(render('{{#flag}}yes{{/flag}}{{^flag}}no{{/flag}}', { flag: false }), 'no')
})

test('an inverted section shows only when empty', () => {
  assert.equal(render('{{^list}}none{{/list}}', { list: [] }), 'none')
  assert.equal(render('{{^list}}none{{/list}}', { list: [1] }), '')
})

test('sections can be nested', () => {
  const data = { groups: [{ name: 'g1', items: ['a', 'b'] }, { name: 'g2', items: [] }] }
  assert.equal(render('{{#groups}}{{name}}:{{#items}}[{{.}}]{{/items}}{{^items}}(none){{/items}};{{/groups}}', data), 'g1:[a][b];g2:(none);')
})

test('dotted names read inside objects', () => {
  assert.equal(render('{{client.name}}', { client: { name: 'Ann' } }), 'Ann')
})

test('comments are dropped', () => {
  assert.equal(render('a{{! this is a note }}b', {}), 'ab')
})

test('whitespace inside the braces is ignored', () => {
  assert.equal(render('{{  title  }}{{# list }}x{{/ list }}', { title: 'T', list: [1, 2] }), 'Txx')
})

test('malformed templates are refused with a plain message', () => {
  assert.throws(() => parse('{{title'), (e: unknown) => e instanceof TemplateError && /never closed/.test(e.message))
  assert.throws(() => parse('{{#a}}x'), /never closed/)
  assert.throws(() => parse('x{{/a}}'), /does not match/)
  assert.throws(() => parse('{{#a}}x{{/b}}'), /does not match/)
  assert.throws(() => parse('{{{raw}}}'), /not allowed/)
  assert.throws(() => parse('{{two words}}'), /not a valid placeholder/)
  assert.throws(() => parse('{{a-b}}'), /not a valid placeholder/)
  assert.throws(() => parse('{{}}'), /not a valid placeholder/)
})

test('sections nested absurdly deep are refused', () => {
  const deep = '{{#a}}'.repeat(25) + '{{/a}}'.repeat(25)
  assert.throws(() => parse(deep), /nested too deeply/)
})

test('placeholdersIn lists every name once', () => {
  assert.deepEqual(placeholdersIn('{{a}} {{#b}}{{c}}{{.}}{{/b}} {{a}} {{^d}}x{{/d}} {{e.f}}').sort(), ['a', 'b', 'c', 'd', 'e.f'])
})
