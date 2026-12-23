/**
 * Makes user-written layout HTML safe to show. A layout is page markup and styling, nothing more:
 * no scripts, no forms, no frames, no event handlers, no links to other sites' resources.
 *
 * This is one of three layers. The page is also shown in a sandboxed frame with scripting off, and
 * with a content security policy that forbids loading anything from the network (see pdfRender.ts).
 */

const ALLOWED_TAGS = new Set(
  ('a abbr article aside b blockquote br caption cite code col colgroup dd div dl dt em figcaption figure footer ' +
    'h1 h2 h3 h4 h5 h6 header hr i img li main mark nav ol p pre q s section small span strong style sub sup ' +
    'table tbody td tfoot th thead time tr u ul').split(' '),
)

/** Removed together with everything inside them (anything else not allowed keeps its text). */
const DROP_WITH_CONTENT = new Set(
  ('script iframe frame frameset object embed applet link meta base form input button textarea select option ' +
    'svg math template noscript video audio source track canvas title head').split(' '),
)

const ALLOWED_ATTRS = new Set(
  'class id style title lang dir colspan rowspan align valign width height alt src href datetime'.split(' '),
)

const IMAGE_DATA_URL = /^data:image\/(png|jpe?g|gif|webp);base64,[a-z0-9+/=\s]+$/i
const SAFE_LINK = /^(https?:|mailto:|tel:)/i
const UNSAFE_CSS = /@import|expression\s*\(|javascript:|behavior\s*:|-moz-binding/i

/** Replace every url(...) that is not an embedded image, so styles cannot fetch anything. */
function stripCssUrls(css: string): string {
  return css.replace(/url\(\s*(['"]?)(.*?)\1\s*\)/gi, (whole, _q, target: string) =>
    IMAGE_DATA_URL.test(target.trim()) ? whole : 'none',
  )
}

export interface Sanitized {
  html: string
  /** What was taken out, in words, for the editor to show. */
  removed: string[]
}

export function sanitizeHtml(html: string): Sanitized {
  const removed = new Set<string>()
  const doc = new DOMParser().parseFromString(`<!doctype html><html><head></head><body>${html}</body></html>`, 'text/html')

  const clean = (parent: Element) => {
    for (const node of Array.from(parent.childNodes)) {
      if (node.nodeType === Node.COMMENT_NODE) {
        node.remove()
        continue
      }
      if (node.nodeType !== Node.ELEMENT_NODE) continue

      const el = node as Element
      const tag = el.tagName.toLowerCase()

      if (DROP_WITH_CONTENT.has(tag)) {
        removed.add(`<${tag}> element`)
        el.remove()
        continue
      }
      if (!ALLOWED_TAGS.has(tag)) {
        removed.add(`<${tag}> element (its text was kept)`)
        clean(el)
        el.replaceWith(...Array.from(el.childNodes))
        continue
      }

      if (tag === 'style') {
        const css = el.textContent ?? ''
        if (UNSAFE_CSS.test(css)) {
          removed.add('a <style> block with @import or script-like rules')
          el.remove()
          continue
        }
        el.textContent = stripCssUrls(css)
        continue
      }

      for (const attr of Array.from(el.attributes)) {
        const name = attr.name.toLowerCase()
        const value = attr.value
        let keep = ALLOWED_ATTRS.has(name)
        if (keep && name === 'style' && UNSAFE_CSS.test(value)) keep = false
        if (keep && name === 'src') keep = tag === 'img' && IMAGE_DATA_URL.test(value.trim())
        if (keep && name === 'href') keep = tag === 'a' && SAFE_LINK.test(value.trim())
        if (!keep) {
          removed.add(name.startsWith('on') ? `the "${name}" event handler` : `the "${name}" attribute`)
          el.removeAttribute(attr.name)
        } else if (name === 'style') {
          el.setAttribute('style', stripCssUrls(value))
        }
      }

      if (tag === 'img' && !el.hasAttribute('src')) {
        removed.add('an <img> that is not an embedded image')
        el.remove()
        continue
      }
      if (tag === 'a') el.setAttribute('rel', 'noopener noreferrer')

      clean(el)
    }
  }

  clean(doc.body)
  return { html: doc.body.innerHTML, removed: [...removed].sort() }
}
