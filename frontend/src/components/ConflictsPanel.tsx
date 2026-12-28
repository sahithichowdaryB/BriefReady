import { Button } from '../widgets'
import type { ViewContradiction } from '../lib/edits'
import { countProblems, kindOf } from '../lib/problems'

interface Props {
  conflicts: ViewContradiction[]
  selectedId: string | null
  onSelect: (id: string | null) => void
  onDismiss: (id: string) => void
  onRestore: (id: string) => void
}

/** Things the client wrote that cannot both stand, each with both quotes. Settle these before quoting. */
export function ConflictsPanel({ conflicts, selectedId, onSelect, onDismiss, onRestore }: Props) {
  const active = conflicts.filter((c) => !c.dismissed)
  const dismissed = conflicts.filter((c) => c.dismissed)
  if (conflicts.length === 0) {
    return (
      <p className="card border-l-4 border-l-emerald-600 px-5 py-3 text-sm text-emerald-900">
        <span aria-hidden="true">✓ </span>No conflicts or risks found in this request.
      </p>
    )
  }
  const contradicting = active.some((c) => kindOf(c) === 'conflict')

  const show = (c: ViewContradiction) => {
    onSelect(c.id)
    document.getElementById(`conflict-${c.id}-0`)?.scrollIntoView({ block: 'center', behavior: 'smooth' })
  }

  return (
    <section
      aria-label="Conflicts and risks"
      className={`card border-l-4 p-5 ${contradicting ? 'border-l-rose-500' : active.length > 0 ? 'border-l-amber-500' : 'border-l-emerald-600'}`}
    >
      {active.length > 0 && (
        <>
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="eyebrow">{countProblems(active)} in the request</h2>
            <p className="text-xs text-neutral-600">A conflict: two statements contradict. A risk: one depends on something undecided. Settle them before you quote.</p>
          </div>

          <ol className="mt-4 space-y-4">
            {active.map((c, n) => (
              <li
                key={c.id}
                className={`rounded-xl border p-4 ${c.id === selectedId ? 'border-rose-300 bg-rose-50/50' : 'border-neutral-200'}`}
              >
                <div className="flex items-start gap-3">
                  <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-ink text-xs font-semibold text-white">
                    {n + 1}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="font-medium">
                      <span
                        className={`mr-2 rounded-md border px-1.5 py-0.5 align-middle text-[10px] font-semibold tracking-wider uppercase ${
                          kindOf(c) === 'conflict' ? 'border-rose-700 bg-rose-700 text-white' : 'border-amber-600 bg-amber-50 text-amber-900'
                        }`}
                      >
                        {kindOf(c)}
                      </span>
                      {c.summary}
                    </p>
                    <div className="mt-3 grid gap-2 md:grid-cols-2">
                      {c.evidence.map((e, i) => (
                        <blockquote key={e.start} className="border-l-2 border-neutral-400 pl-3 text-sm text-neutral-700 italic">
                          <span className="mb-0.5 block text-[10px] font-semibold tracking-wider text-neutral-500 uppercase not-italic">
                            Client wrote {i === 0 ? 'first' : 'later'}
                          </span>
                          “{e.quote}”
                        </blockquote>
                      ))}
                    </div>
                    {c.question && <p className="mt-3 text-sm">Ask: {c.question}</p>}
                    <div className="mt-3 flex flex-wrap gap-2">
                      <Button size="sm" onClick={() => show(c)}>
                        Show in request
                      </Button>
                      <Button variant="ghost" size="sm" onClick={() => onDismiss(c.id)}>
                        Not a {kindOf(c)}
                      </Button>
                    </div>
                  </div>
                </div>
              </li>
            ))}
          </ol>
        </>
      )}

      {active.length === 0 && (
        <p className="text-sm text-emerald-900">
          <span aria-hidden="true">✓ </span>Nothing left to resolve: you dismissed {dismissed.length === 1 ? 'the one' : `all ${dismissed.length}`} found.
        </p>
      )}

      {dismissed.length > 0 && (
        <details className="mt-4 text-sm">
          <summary className="cursor-pointer text-xs font-medium text-neutral-500">
            {dismissed.length} dismissed
          </summary>
          <ul className="mt-2 space-y-2">
            {dismissed.map((c) => (
              <li key={c.id} className="flex items-center justify-between gap-3 text-neutral-600">
                <span className="min-w-0 truncate">{c.summary}</span>
                <Button variant="link" size="sm" className="shrink-0" onClick={() => onRestore(c.id)}>
                  Restore
                </Button>
              </li>
            ))}
          </ul>
        </details>
      )}
    </section>
  )
}
