import { Button } from '../widgets'
import type { TimelineEvent, TimelineKind } from '../lib/history'
import { dateOf } from '../lib/replies'

interface Props {
  timeline: TimelineEvent[]
  onRemoveAsk: (id: string) => void
}

const KIND_LABEL: Record<TimelineKind, string> = {
  analysed: 'Analysed',
  asked: 'Asked',
  replied: 'Replied',
  changed: 'Changed',
  dismissed: 'Changed',
  scope: 'Scope',
}

function Entry({ event, onRemoveAsk }: { event: TimelineEvent; onRemoveAsk: (id: string) => void }) {
  const recordedLater = event.recordedAt && event.at && dateOf(event.recordedAt) !== dateOf(event.at)
  return (
    <li className="relative pl-6">
      <span aria-hidden="true" className="absolute top-2 -left-[5px] size-2.5 rounded-full border-2 border-accent bg-white shadow-[0_0_0_3px_rgb(109_94_252/0.15)]" />
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
        <span className="text-xs font-medium text-neutral-500 tabular-nums">{event.at ? dateOf(event.at) : 'No date recorded'}</span>
        <span className="rounded-md border border-neutral-300 px-1.5 py-0.5 text-[10px] font-semibold tracking-wider text-neutral-600 uppercase">
          {KIND_LABEL[event.kind]}
        </span>
      </div>
      <p className="mt-1 text-sm font-medium">{event.title}</p>
      {event.lines.map((line) => (
        <p key={line} className="text-sm text-neutral-600">
          {line}
        </p>
      ))}
      {event.quotes.map((quote) => (
        <p key={quote} className="mt-1 border-l-2 border-neutral-400 pl-3 text-sm text-neutral-700 italic">
          Client wrote: “{quote}”
        </p>
      ))}
      {recordedLater && <p className="mt-1 text-xs text-neutral-500">Recorded {dateOf(event.recordedAt!)}</p>}
      {event.askId && (
        <Button
          variant="link"
          size="sm"
          className="mt-1"
          onClick={() => {
            if (window.confirm('Remove this record? It only removes the note that you asked.')) onRemoveAsk(event.askId!)
          }}
        >
          Remove this record
        </Button>
      )}
    </li>
  )
}

/**
 * The whole story of a brief, oldest first: when it was analysed, when you asked, what the client
 * replied and when, and what you changed. BriefReady never sends the email, so "asked" is a note you
 * make yourself.
 */
export function HistoryPanel({ timeline, onRemoveAsk }: Props) {
  const dated = timeline.filter((e) => e.at !== null)
  const undated = timeline.filter((e) => e.at === null)

  return (
    <section aria-label="History" className="card p-5">
      <h2 className="eyebrow">History</h2>

      <ol className="mt-5 space-y-5 border-l border-neutral-300 pl-0">
        {dated.map((event) => (
          <Entry key={event.id} event={event} onRemoveAsk={onRemoveAsk} />
        ))}
      </ol>

      {undated.length > 0 && (
        <div className="mt-6">
          <h3 className="eyebrow mb-1">No date recorded</h3>
          <p className="mb-3 text-xs text-neutral-500">Changes you made before dates were kept. They still apply; only the day is unknown.</p>
          <ol className="space-y-5 border-l border-neutral-300">
            {undated.map((event) => (
              <Entry key={event.id} event={event} onRemoveAsk={onRemoveAsk} />
            ))}
          </ol>
        </div>
      )}
    </section>
  )
}
