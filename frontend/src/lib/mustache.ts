/**
 * A small template engine for PDF layouts, in the Mustache style:
 *
 *   {{name}}                   a value, always HTML-escaped
 *   {{#list}} ... {{/list}}    repeat for each item of a list; or show once if the value is set
 *   {{^list}} ... {{/list}}    show only if the list is empty or the value is not set
 *   {{.}}                      the current item, when the list holds plain text
 *   {{! a note }}              a comment, left out of the result
 *
 * There is no way to insert raw HTML or run code, on purpose: the templates are written by users.
 * This file imports nothing, so it runs under plain Node as well (see tests/).
 */

export class TemplateError extends Error {}

type Section = { t: 'section'; name: string; inverted: boolean; children: Node[] }
type Node = { t: 'text'; value: string } | { t: 'var'; name: string } | Section

const NAME = /^(\.|[A-Za-z_]\w*(\.[A-Za-z_]\w*)*)$/
const MAX_DEPTH = 20

export function parse(template: string): Node[] {
  const root: Node[] = []
  const open: Section[] = []
  let current = root
  let pos = 0

  while (pos < template.length) {
    const start = template.indexOf('{{', pos)
    if (start === -1) {
      current.push({ t: 'text', value: template.slice(pos) })
      break
    }
    if (start > pos) current.push({ t: 'text', value: template.slice(pos, start) })

    const end = template.indexOf('}}', start + 2)
    if (end === -1) throw new TemplateError('A "{{" is never closed with "}}".')
    const tag = template.slice(start + 2, end).trim()
    pos = end + 2

    if (tag.startsWith('{')) throw new TemplateError('Raw HTML placeholders ("{{{ }}}") are not allowed.')
    if (tag.startsWith('!')) continue

    const kind = tag[0]
    const name = (kind === '#' || kind === '^' || kind === '/' ? tag.slice(1) : tag).trim()
    if (!NAME.test(name)) throw new TemplateError(`"${name || tag}" is not a valid placeholder name.`)

    if (kind === '#' || kind === '^') {
      if (open.length >= MAX_DEPTH) throw new TemplateError('Sections are nested too deeply.')
      const section: Section = { t: 'section', name, inverted: kind === '^', children: [] }
      current.push(section)
      open.push(section)
      current = section.children
    } else if (kind === '/') {
      const closing = open.pop()
      if (!closing || closing.name !== name) throw new TemplateError(`"{{/${name}}}" does not match an open section.`)
      current = open.length ? open[open.length - 1].children : root
    } else {
      current.push({ t: 'var', name })
    }
  }

  if (open.length) throw new TemplateError(`The section "{{#${open[open.length - 1].name}}}" is never closed.`)
  return root
}

const ESCAPES: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }
export const escapeHtml = (text: string) => text.replace(/[&<>"']/g, (c) => ESCAPES[c])

const own = (value: unknown, key: string): boolean =>
  typeof value === 'object' && value !== null && Object.prototype.hasOwnProperty.call(value, key)

function lookup(name: string, stack: unknown[]): unknown {
  if (name === '.') return stack[stack.length - 1]
  const [first, ...rest] = name.split('.')
  for (let i = stack.length - 1; i >= 0; i--) {
    if (!own(stack[i], first)) continue
    let value: unknown = (stack[i] as Record<string, unknown>)[first]
    for (const key of rest) value = own(value, key) ? (value as Record<string, unknown>)[key] : undefined
    return value
  }
  return undefined
}

const isEmpty = (value: unknown) =>
  value === undefined || value === null || value === false || value === '' || value === 0 || Number.isNaN(value) ||
  (Array.isArray(value) && value.length === 0)

function show(value: unknown): string {
  if (typeof value === 'string') return escapeHtml(value)
  if (typeof value === 'number' || typeof value === 'boolean') return String(value)
  return '' // a missing value, or a list or object, prints nothing
}

function renderNodes(nodes: Node[], stack: unknown[]): string {
  let out = ''
  for (const node of nodes) {
    if (node.t === 'text') out += node.value
    else if (node.t === 'var') out += show(lookup(node.name, stack))
    else {
      const value = lookup(node.name, stack)
      if (node.inverted) {
        if (isEmpty(value)) out += renderNodes(node.children, stack)
      } else if (Array.isArray(value)) {
        for (const item of value) out += renderNodes(node.children, [...stack, item])
      } else if (!isEmpty(value)) {
        const inside = typeof value === 'object' ? [...stack, value] : stack
        out += renderNodes(node.children, inside)
      }
    }
  }
  return out
}

/** Fill a template with data. Throws TemplateError if the template is malformed. */
export function render(template: string, data: unknown): string {
  return renderNodes(parse(template), [data])
}

/** Every placeholder name the template uses (without the "." that means "this item"). */
export function placeholdersIn(template: string): string[] {
  const names = new Set<string>()
  const walk = (nodes: Node[]) => {
    for (const node of nodes) {
      if (node.t === 'text') continue
      if (node.name !== '.') names.add(node.name)
      if (node.t === 'section') walk(node.children)
    }
  }
  walk(parse(template))
  return [...names]
}
