import { useMemo, useState } from 'react'
import { Button, Dropdown } from '../widgets'
import type { ViewBrief } from '../lib/edits'
import type { ScopeCheck } from '../types/brief'
import { buildExport, fileStem } from '../lib/export'
import { DEFAULT_LAYOUT_ID, type Layout } from '../lib/layouts'
import { TemplateError } from '../lib/mustache.ts'
import { buildPdfData } from '../lib/pdfData.ts'
import { renderLayout } from '../lib/pdfRender'
import { printHtml } from '../lib/printHtml'
import { tried } from '../lib/tried'

interface Props {
  view: ViewBrief
  /** The client's request as analysed (already redacted). */
  sourceText: string
  /** The later messages the user checked and kept: what they ask for goes in the PDF, apart from what was agreed. */
  scopeChecks: ScopeCheck[]
  layouts: Layout[]
  /** The signed-in user's name, for layouts that print "prepared by". */
  author: string | null
}

const REMEMBERED = 'briefready.layout'

/** Take the brief out of the app as a PDF. Needs no account. */
export function ExportBar({ view, sourceText, scopeChecks, layouts, author }: Props) {
  const [includeSource, setIncludeSource] = useState(false)
  const [today] = useState(() => new Date())
  const [chosen, setChosen] = useState(() => localStorage.getItem(REMEMBERED) ?? DEFAULT_LAYOUT_ID)
  const [pdfProblem, setPdfProblem] = useState<string | null>(null)

  // A layout deleted since it was picked no longer counts.
  const layout = layouts.find((l) => l.id === chosen) ?? layouts.find((l) => l.id === DEFAULT_LAYOUT_ID) ?? layouts[0]

  const doc = useMemo(
    () => buildExport(view, sourceText, { includeSource, date: today, scopeChecks }),
    [view, sourceText, includeSource, today, scopeChecks],
  )
  const stem = fileStem(doc, today)

  const savePdf = () => {
    setPdfProblem(null)
    try {
      const { document: page } = renderLayout(layout.html, buildPdfData(doc, author), doc.title)
      printHtml(page, stem)
      tried('pdf')
    } catch (e) {
      if (!(e instanceof TemplateError)) throw e
      console.error('Layout cannot be used', layout.name, e.message)
      setPdfProblem(`The layout "${layout.name}" cannot be used. Choose another one.`)
    }
  }

  const pick = (id: string) => {
    setChosen(id)
    localStorage.setItem(REMEMBERED, id)
  }

  return (
    <section aria-label="Export" className="card flex flex-wrap items-center gap-x-4 gap-y-3 px-5 py-3 text-sm">
      <span className="eyebrow">Export</span>
      <Button size="sm" onClick={savePdf} data-tour="export-pdf">
        Save as PDF
      </Button>
      {layouts.length > 1 && (
        <div className="flex items-center gap-2 text-xs text-neutral-600">
          <span>Layout</span>
          <Dropdown label="Layout" size="sm" value={layout.id} options={layouts.map((l) => ({ value: l.id, label: l.name }))} onChange={pick} />
        </div>
      )}
      <label className="flex items-center gap-2 text-xs text-neutral-600">
        <input
          type="checkbox"
          checked={includeSource}
          onChange={(e) => setIncludeSource(e.target.checked)}
          className="size-4 accent-ink"
        />
        Include the client's request
      </label>
      {pdfProblem && (
        <p role="alert" className="w-full border-l-2 border-ink pl-2 text-xs">
          {pdfProblem}
        </p>
      )}
    </section>
  )
}
