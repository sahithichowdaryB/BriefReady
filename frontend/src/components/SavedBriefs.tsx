import { useEffect, useState } from 'react'
import { Button, IconButton } from '../widgets'
import { busyWhile } from '../lib/busy'
import { useBusy } from '../lib/useBusy'
import { deleteBrief, listBriefs, type SavedBriefSummary } from '../lib/briefs'
import { Icon } from './Icon'
import { StatusChip } from './StatusChip'
import { StatusSummary } from './StatusSummary'
import { tally } from '../lib/status'

interface Props {
  currentId: string | null
  onOpen: (id: string) => void
  onDeleted: (id: string) => void
  onNew: () => void
}

export function SavedBriefs({ currentId, onOpen, onDeleted, onNew }: Props) {
  const [briefs, setBriefs] = useState<SavedBriefSummary[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  useBusy(briefs === null && !error, 'Loading your saved briefs…', true)

  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let current = true
    listBriefs()
      .then((rows) => current && setBriefs(rows))
      .catch((e) => current && setError(e instanceof Error ? e.message : 'Could not load saved briefs.'))
    return () => {
      current = false
    }
  }, [attempt])

  const remove = async (b: SavedBriefSummary) => {
    if (!window.confirm(`Delete "${b.title}"? This cannot be undone.`)) return
    try {
      await busyWhile('Deleting your brief…', () => deleteBrief(b.id))
      setBriefs((rows) => rows?.filter((r) => r.id !== b.id) ?? null)
      onDeleted(b.id)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not delete this brief.')
    }
  }

  return (
    <div className="page-in">
      <h1 className="page-title mb-8">Saved briefs</h1>

      {error && (
        <p role="alert" className="mb-6 border-l-2 border-ink bg-white px-3 py-2 text-sm">
          {error}{' '}
          {briefs === null && (
            <Button
              variant="link-strong"
              onClick={() => {
                setError(null)
                setAttempt((n) => n + 1)
              }}
            >
              Try again
            </Button>
          )}
        </p>
      )}

      {briefs && briefs.length > 0 && <StatusSummary counts={tally(briefs.map((b) => b.status?.kind ?? null))} />}

      <div className="card overflow-hidden">
        {briefs === null && !error && <p className="p-6 text-sm text-neutral-500">Loading…</p>}

        {briefs?.length === 0 && (
          <div className="flex flex-col items-center px-6 py-14 text-center">
            <span className="bob flex size-16 items-center justify-center rounded-2xl bg-gradient-to-br from-accent-soft to-white shadow-lift ring-1 ring-accent/20">
              <Icon name="saved" className="size-7 text-accent" />
            </span>
            <p className="mt-4 font-medium">Nothing saved yet</p>
            <p className="mt-1 max-w-xs text-sm text-neutral-500">
              Analyse a client request, then choose Save brief to keep it here.
            </p>
            <Button variant="primary" icon="plus" className="mt-5" onClick={onNew}>
              New brief
            </Button>
          </div>
        )}

        {briefs && briefs.length > 0 && (
          <ul className="stagger divide-y divide-neutral-100">
            {briefs.map((b) => (
              <li
                key={b.id}
                className="group relative flex items-center justify-between gap-4 px-5 py-4 transition-colors duration-200 before:absolute before:inset-y-3 before:left-0 before:w-1 before:rounded-full before:bg-gradient-to-b before:from-accent before:to-aqua before:opacity-0 before:transition-opacity hover:bg-accent-soft/40 hover:before:opacity-100"
              >
                <div className="min-w-0">
                  <p className="font-medium break-words">
                    {b.title}
                    {b.id === currentId && (
                      <span className="ml-2 rounded-md bg-gradient-to-r from-accent to-accent-deep px-1.5 py-0.5 align-middle text-[10px] font-semibold tracking-wider text-white uppercase">
                        Current
                      </span>
                    )}
                  </p>
                  {b.status && b.progress && (
                    <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1">
                      <StatusChip kind={b.status.kind} label={b.status.label} />
                      <span className="text-xs text-neutral-600">{b.status.detail}</span>
                    </div>
                  )}
                  <p className="mt-1.5 text-xs text-neutral-500">
                    {b.progress && `${b.progress.settled} of ${b.progress.total} settled · `}Updated {new Date(b.updated_at).toLocaleString()}
                  </p>
                </div>
                <div className="flex shrink-0 gap-2">
                  <Button size="sm" onClick={() => onOpen(b.id)}>
                    Open
                  </Button>
                  <IconButton icon="trash" label={`Delete ${b.title}`} onClick={() => remove(b)} />
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  )
}
