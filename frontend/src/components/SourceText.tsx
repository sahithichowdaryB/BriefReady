import type { ReactNode } from 'react'
import type { ViewContradiction, ViewVague } from '../lib/edits'
import type { BriefItem, Label } from '../types/brief'
import { covering, pickSpan } from '../lib/spans'

const HIGHLIGHT: Record<Label, string> = {
  confirmed: 'bg-emerald-100 text-emerald-950',
  unclear: 'bg-amber-100 text-amber-950',
  missing: 'bg-neutral-100 text-ink',
}

interface Props {
  text: string
  items: BriefItem[]
  /** Conflicts the user has not dismissed. */
  conflicts: ViewContradiction[]
  /** Vague words the user has not dismissed. */
  vague: ViewVague[]
  selectedField: string | null
  selectedConflict: string | null
  selectedVague: string | null
  onSelect: (field: string) => void
  onSelectConflict: (id: string) => void
  onSelectVague: (id: string) => void
}

/**
 * The client's request, marked up: every cited span highlighted by what it settles, and every
 * conflicting statement underlined with a small number that matches the conflicts panel.
 */
export function SourceText({
  text,
  items,
  conflicts,
  vague,
  selectedField,
  selectedConflict,
  selectedVague,
  onSelect,
  onSelectConflict,
  onSelectVague,
}: Props) {
  const itemSpans = items
    .flatMap((item) => item.evidence.map((e) => ({ start: e.start, end: e.end, field: item.field, label: item.label })))
    .sort((a, b) => a.start - b.start)
  const conflictSpans = conflicts.flatMap((c, n) =>
    c.evidence.map((e, i) => ({ start: e.start, end: e.end, id: c.id, number: n + 1, index: i })),
  )

  const vagueSpans = vague.flatMap((v) => v.spans.map((e, i) => ({ start: e.start, end: e.end, id: v.id, index: i })))

  // Cut the text wherever any span starts or ends, so a span can overlap another without losing either.
  const cuts = new Set<number>([0, text.length])
  for (const s of [...itemSpans, ...conflictSpans, ...vagueSpans]) {
    cuts.add(Math.min(Math.max(s.start, 0), text.length))
    cuts.add(Math.min(Math.max(s.end, 0), text.length))
  }
  const points = [...cuts].sort((a, b) => a - b)

  const parts: ReactNode[] = []
  for (let k = 0; k < points.length - 1; k++) {
    const [from, to] = [points[k], points[k + 1]]
    const piece = text.slice(from, to)
    const item = pickSpan(covering(itemSpans, from, to), selectedField)
    const inConflict = conflictSpans.filter((s) => s.start <= from && to <= s.end)
    const inVague = vagueSpans.filter((s) => s.start <= from && to <= s.end)

    if (!item && inConflict.length === 0 && inVague.length === 0) {
      parts.push(piece)
    } else {
      const chosen = inConflict.find((s) => s.id === selectedConflict)
      const classes = [
        // A vague word is only underlined, so it keeps the text's own spacing; highlights get padding.
        item || inConflict.length ? 'rounded px-1 py-0.5 box-decoration-clone' : 'rounded box-decoration-clone',
        item ? `cursor-pointer font-medium ${HIGHLIGHT[item.label]}` : 'cursor-pointer bg-transparent text-inherit', // not the browser's yellow
        inConflict.length ? 'underline decoration-rose-500 decoration-wavy decoration-2 underline-offset-4' : '',
        !inConflict.length && inVague.length ? 'underline decoration-accent decoration-dotted decoration-2 underline-offset-4' : '',
        item && item.field === selectedField ? 'outline-2 outline-offset-2 outline-accent' : '',
        chosen || inVague.some((v) => v.id === selectedVague) ? 'outline-2 outline-dashed outline-offset-2 outline-accent' : '',
      ]
      const opens = inConflict.find((s) => s.start === from)
      const opensVague = inVague.find((s) => s.start === from)
      const pick = () => {
        if (item) onSelect(item.field)
        else if (inConflict.length) onSelectConflict(inConflict[0].id)
        else onSelectVague(inVague[0].id)
      }
      parts.push(
        <mark
          key={`m${from}`}
          id={opens ? `conflict-${opens.id}-${opens.index}` : opensVague ? `vague-${opensVague.id}-${opensVague.index}` : undefined}
          data-fields={covering(itemSpans, from, to).map((s) => s.field).join(' ') || undefined}
          tabIndex={0}
          role="button"
          onClick={pick}
          onKeyDown={(e) => {
            if (e.key !== 'Enter' && e.key !== ' ') return
            e.preventDefault()
            pick()
          }}
          className={classes.filter(Boolean).join(' ')}
        >
          {piece}
        </mark>,
      )
    }

    // A small number after the end of each conflicting statement, matching the panel.
    for (const s of conflictSpans.filter((c) => c.end === to)) {
      parts.push(
        <sup
          key={`n${s.id}-${s.index}`}
          className="mx-0.5 rounded bg-rose-600 px-1 py-0.5 text-[10px] font-semibold text-white not-italic"
          aria-label={`Part of conflict ${s.number}`}
        >
          {s.number}
        </sup>,
      )
    }
  }

  return (
    <section data-tour="source-text" className="card p-5">
      <h2 className="eyebrow mb-2">Client's request</h2>
      <ul aria-label="What the highlighting means" className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-neutral-700">
        <li>
          <span className={`rounded px-1.5 py-0.5 font-medium ${HIGHLIGHT.confirmed}`}>Green: Confirmed</span>
        </li>
        <li>
          <span className={`rounded px-1.5 py-0.5 font-medium ${HIGHLIGHT.unclear}`}>Yellow: Unclear</span>
        </li>
        {conflicts.length > 0 && (
          <li>
            <span className="underline decoration-rose-500 decoration-wavy decoration-2 underline-offset-4">Wavy line: Conflict or risk</span>
          </li>
        )}
        {vague.length > 0 && (
          <li>
            <span className="underline decoration-accent decoration-dotted decoration-2 underline-offset-4">Dotted line: Vague word</span>
          </li>
        )}
      </ul>
      <p className="text-sm leading-7 whitespace-pre-wrap">{parts}</p>
    </section>
  )
}
