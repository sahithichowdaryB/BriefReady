import { useState } from 'react'
import { Button } from '../widgets'
import { randomHex } from '../lib/random'
import { isValidReceivedDay, todayDay } from '../lib/replies'
import type { Ask } from '../types/brief'

interface Props {
  /** Decisions that still carry a question, which a recorded "I asked" can cover. */
  askable: { field: string; label: string }[]
  onAsk: (ask: Ask) => void
  onClose: () => void
}

/** BriefReady never sends the email, so when you asked is a note you make yourself. */
export function RecordAsk({ askable, onAsk, onClose }: Props) {
  const [day, setDay] = useState(() => todayDay())
  const [picked, setPicked] = useState(() => new Set(askable.map((a) => a.field)))

  const toggle = (field: string) =>
    setPicked((current) => {
      const next = new Set(current)
      if (!next.delete(field)) next.add(field)
      return next
    })
  const record = () => {
    if (picked.size === 0 || !isValidReceivedDay(day)) return
    onAsk({ id: randomHex(8), at: new Date().toISOString(), sent_on: day, fields: askable.filter((a) => picked.has(a.field)).map((a) => a.field) })
    onClose()
  }

  return (
    <div className="mb-4 rounded-xl border border-neutral-300 p-4" role="group" aria-label="Record that you asked">
      <p className="text-sm font-medium">When did you ask the client?</p>
      <p className="mt-1 text-xs text-neutral-600">BriefReady never sends the email, so this is your own note of when you did, kept in the History.</p>
      <label className="mt-3 flex flex-wrap items-center gap-2 text-sm">
        <span className="font-medium">Day you sent the questions</span>
        <input type="date" value={day} max={todayDay()} onChange={(e) => setDay(e.target.value)} className="rounded-lg border border-neutral-300 bg-white px-2 py-1 text-sm" />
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
        <Button size="sm" onClick={onClose}>
          Cancel
        </Button>
      </div>
    </div>
  )
}
