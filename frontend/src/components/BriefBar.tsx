import type { BriefStatus, Progress } from '../lib/status'
import { Button } from '../widgets'
import { BrickBurst } from './Bricks'
import { StatusChip } from './StatusChip'
import { dateOf } from '../lib/replies'

interface Props {
  title: string
  progress: Progress
  status: BriefStatus
  /** When it was last saved (an ISO time), if it has been. */
  savedAt: string | null
  onNew: () => void
  /** There are changes that are not saved yet. */
  dirty: boolean
  saving: boolean
  /** Why the last save failed, if it did. */
  message: string | null
  onSave: () => void
}

/** What heads the page when a saved brief is open: which brief, where it stands, and the way out to a new one. */
export function BriefBar({ title, progress, status, savedAt, onNew, dirty, saving, message, onSave }: Props) {
  const percent = progress.total === 0 ? 0 : Math.round((progress.settled / progress.total) * 100)
  return (
    <section data-tour="brief-bar" aria-label="This brief" className="card page-in relative flex flex-wrap items-center justify-between gap-x-6 gap-y-4 overflow-hidden px-5 py-4">
      <div aria-hidden="true" className="bar-fill absolute inset-x-0 top-0 h-1.5" />
      {status.kind === 'settled' && <BrickBurst />}
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="min-w-0 text-2xl font-semibold tracking-tight break-words">{title}</h1>
          <StatusChip kind={status.kind} label={status.label} />
        </div>
        <p className="mt-1 text-sm text-neutral-500">{status.detail}</p>
        {savedAt && <p className="mt-0.5 text-xs text-neutral-500">Last saved {dateOf(savedAt)}</p>}
        {message && (
          <p id="save-message" role="alert" className="mt-3 rounded-lg border border-ink bg-neutral-100 px-3 py-2 text-sm font-medium">
            {message}
          </p>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
        <div className="w-40">
          <p className="text-right text-xs font-medium text-neutral-600">
            {progress.settled} of {progress.total} settled
          </p>
          <div className="mt-1.5 h-4 overflow-hidden rounded-md border-2 border-ink bg-neutral-200" role="progressbar" aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100} aria-label="Decisions settled">
            <div className="bar-fill h-full transition-all duration-700" style={{ width: `${percent}%` }} />
          </div>
        </div>
        {dirty && (
          <Button variant="primary" onClick={onSave} disabled={saving}>
            {saving ? 'Saving…' : 'Save changes'}
          </Button>
        )}
        <Button icon="plus" onClick={onNew}>
          Analyse a new request
        </Button>
      </div>
    </section>
  )
}
