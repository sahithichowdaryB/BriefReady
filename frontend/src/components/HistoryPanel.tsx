import { useState } from 'react'
import { Button } from '../widgets'
import type { TimelineEvent, TimelineKind } from '../lib/history'
import { randomHex } from '../lib/random'
import { dateOf, isValidReceivedDay, todayDay } from '../lib/replies'
import type { Ask } from '../types/brief'

interface Props {
  timeline: TimelineEvent[]
  /** Decisions that still carry a question, which a recorded "I asked" can cover. */
  askable: { field: string; label: string }[]
  onAsk: (ask: Ask) => void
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
export function HistoryPanel({ timeline, askable, onAsk, onRemoveAsk }: Props) {
  const [open, setOpen] = useState(false)
  const [day, setDay] = useState(() => todayDay())
  const [picked, setPicked] = useState<Set<string>>(new Set())

  const dated = timeline.filter((e) => e.at !== null)
  const undated = timeline.filter((e) => e.at === null)

  const start = () => {
    setPicked(new Set(askable.map((a) => a.field)))
    setDay(todayDay())
    setOpen(true)
  }
  const toggle = (field: string) =>
    setPicked((current) => {
      const next = new Set(current)
      if (!next.delete(field)) next.add(field)
      return next
    })
  const record = () => {
    if (picked.size === 0 || !isValidReceivedDay(day)) return
    onAsk({ id: randomHex(8), at: new Date().toISOString(), sent_on: day, fields: askable.filter((a) => picked.has(a.field)).map((a) => a.field) })
    setOpen(false)
  }

  return (
    <section aria-label="History" className="card p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="eyebrow">History</h2>
        </div>
        {!open && (
          <Button size="sm" onClick={start} disabled={askable.length === 0}>
            Record that I asked
          </Button>
        )}
      </div>

      {open && (
        <div className="mt-4 rounded-xl border border-neutral-300 p-4" role="group" aria-label="Record that you asked">
          <p className="text-sm font-medium">When did you ask the client?</p>
          <p className="mt-1 text-xs text-neutral-500">
            BriefReady never sends the email, so this is your own note of when you did, kept in the History.
          </p>
          <label className="mt-3 flex flex-wrap items-center gap-2 text-sm">
            <span className="font-medium">Day you sent the questions</span>
            <input
              type="date"
              value={day}
              max={todayDay()}
              onChange={(e) => setDay(e.target.value)}
              className="rounded-lg border border-neutral-300 bg-white px-2 py-1 text-sm"
            />
          </label>
          {!isValidReceivedDay(day) && (
            <p role="alert" className="mt-2 border-l-2 border-ink pl-2 text-xs">
              Choose a real date that is not in the future.
            </p>
          )}
          <fieldset className="mt-3">
            <legend className="text-sm font-medium">Questions you asked about</legend>
            <ul className="mt-1 grid gap-1 sm:grid-cols-2">
              {askable.map((a) => (
                <li key={a.field}>
                  <label className="flex items-center gap-2 text-sm">
                    <input type="checkbox" checked={picked.has(a.field)} onChange={() => toggle(a.field)} className="size-4 accent-ink" />
                    {a.label}
                  </label>
                </li>
              ))}
            </ul>
          </fieldset>
          <div className="mt-4 flex gap-2">
            <Button variant="primary" size="sm" onClick={record} disabled={picked.size === 0 || !isValidReceivedDay(day)}>
              Record
            </Button>
            <Button size="sm" onClick={() => setOpen(false)}>
              Cancel
            </Button>
          </div>
        </div>
      )}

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
