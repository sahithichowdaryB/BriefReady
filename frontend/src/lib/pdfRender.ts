import { escapeHtml, render } from './mustache.ts'
import type { PdfData } from './pdfData.ts'
import { sanitizeHtml, type Sanitized } from './sanitizeHtml'

/**
 * Nothing the layout contains may load anything from the network or run: no scripts, no frames,
 * images only if embedded in the page. Added first, so a layout cannot loosen it.
 */
const POLICY = "default-src 'none'; style-src 'unsafe-inline'; img-src data:"

const BASE_STYLE = `
  @page { margin: 16mm; }
  html { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  body { margin: 0; padding: 0; background: #fff; color: #000; font-family: -apple-system, "Segoe UI", Roboto, Helvetica, Arial, sans-serif; }
  * { box-sizing: border-box; }
`

export interface RenderedLayout {
  /** A whole page, ready to show in a sandboxed frame or to print. */
  document: string
  removed: Sanitized['removed']
}

/** Fill a layout with a brief's values, make it safe, and wrap it as a page. Throws TemplateError if it is malformed. */
export function renderLayout(layoutHtml: string, data: PdfData, title: string): RenderedLayout {
  const { html, removed } = sanitizeHtml(render(layoutHtml, data))
  const document = [
    '<!doctype html><html lang="en"><head><meta charset="utf-8">',
    `<meta http-equiv="Content-Security-Policy" content="${POLICY}">`,
    `<title>${escapeHtml(title)}</title>`,
    `<style>${BASE_STYLE}</style>`,
    `</head><body>${html}</body></html>`,
  ].join('')
  return { document, removed }
}

/** How a frame must be sandboxed to show a rendered layout: no scripts at all, but printable. */
export const FRAME_SANDBOX = 'allow-same-origin allow-modals'
