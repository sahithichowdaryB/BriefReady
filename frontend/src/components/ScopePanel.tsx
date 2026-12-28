import { useState } from 'react'
import { Button } from '../widgets'
import { useBusy } from '../lib/useBusy'
import { checkScope } from '../lib/api'
import { dateOf, dayOf, isValidReceivedDay, todayDay } from '../lib/replies'
import { flagLine } from '../lib/scope'
import { randomHex } from '../lib/random'
import { redact } from '../lib/redact'
import type { AgreedItem, ScopeCheck, ScopeFlag } from '../types/brief'
import type { SampleText } from '../lib/samples'
import { tried } from '../lib/tried'
import { SampleChips } from './SampleChips'

interface Props {
  templateId: string
  /** What was agreed: the brief's Confirmed items. */
  agreed: AgreedItem[]
  labelOf: (field: string) => string
  checks: ScopeCheck[]
  onKeep: (check: ScopeCheck) => void
  onRemove: (id: string) => void
  /** Made-up messages to try, for the demo. */
  samples?: SampleText[]
}

const KIND: Record<ScopeFlag['kind'], string> = {
  outside: 'Beyond the agreement',
  changes: 'Changes something agreed',
}

function Flags({ flags, labelOf }: { flags: ScopeFlag[]; labelOf: (field: string) => string }) {
  return (
    <ul className="space-y-3">
      {flags.map((f) => (
        <li key={f.evidence[0]?.start ?? f.summary} className="text-sm">
          <p className="flex flex-wrap items-center gap-2">
            <span className="rounded-md border border-neutral-300 px-1.5 py-0.5 text-[10px] font-semibold tracking-wider text-neutral-600 uppercase">
              {KIND[f.kind]}
            </span>
            <span className="font-medium">{f.summary}</span>
          </p>
          {f.kind === 'changes' && f.related_field && <p className="mt-1 text-xs text-neutral-500">Alters: {labelOf(f.related_field)}</p>}
          {f.evidence.map((e) => (
            <p key={e.start} className="mt-1 border-l-2 border-neutral-400 pl-3 text-neutral-700 italic">
              Client wrote: “{e.quote}”
            </p>
          ))}
        </li>
      ))}
    </ul>
  )
}

/**
 * Paste a later message from the client. BriefReady compares it with what was agreed (the Confirmed items) and
 * shows what it asks for beyond that, with the client's own words. It only flags: you decide what to do, and
 * nothing is kept unless you keep the check.
 */
export function ScopePanel({ templateId, agreed, labelOf, checks, onKeep, onRemove, samples }: Props) {
  const [text, setText] = useState('')
  const [loading, setLoading] = useState(false)
  useBusy(loading, 'Checking the message against the brief…', true)
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState<{ text: string; flags: ScopeFlag[] } | null>(null)
  // The day the client wrote the message: today unless it came earlier.
  const [received, setReceived] = useState(() => todayDay())

  const run = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!text.trim()) return
    setLoading(true)
    setError(null)
    setPending(null)
    try {
      const { text: redacted } = redact(text)
      setPending({ text: redacted, flags: await checkScope(redacted, templateId, agreed) })
      tried('scope')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong.')
    } finally {
      setLoading(false)
    }
  }

  const keep = () => {
    if (!pending || !isValidReceivedDay(received)) return
    onKeep({ id: randomHex(8), at: new Date().toISOString(), received_on: received, text: pending.text, flags: pending.flags })
    setPending(null)
    setText('')
    setReceived(todayDay())
  }

  // Discarding throws the check away along with the message it was made from.
  const discard = () => {
    setPending(null)
    setText('')
    setError(null)
    setReceived(todayDay())
  }

  return (
    <section aria-label="Scope check" className="card p-5">
      <h2 className="eyebrow">New request from the client</h2>

      {agreed.length === 0 ? (
        <p className="mt-3 text-sm text-neutral-500">Nothing is confirmed yet, so there is no agreement to compare a new message with. Apply a client's reply first, or confirm an item yourself with Edit.</p>
      ) : (
        <form onSubmit={run} className="mt-3">
          <p className="text-sm text-neutral-600">
            Did the client ask for more after the brief was agreed? Paste their new message. BriefReady compares it with the
            {agreed.length === 1 ? ' 1 confirmed item' : ` ${agreed.length} confirmed items`} and shows what goes beyond them, in their own words. It only flags; you decide what to do.
          </p>
          {samples && (
            <div className="mt-3">
              <SampleChips name="Sample messages" samples={samples} current={text} onPick={setText} disabled={loading} />
            </div>
          )}
          <label className="mt-3 block">
            <span className="sr-only">The client's new message</span>
            <textarea
              value={text}
              onChange={(e) => setText(e.target.value)}
              rows={4}
              placeholder="Paste the client's new message here."
              className="input resize-y border-dashed p-3 leading-relaxed"
            />
          </label>
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <Button type="submit" variant="primary" disabled={loading || !text.trim()}>
              {loading ? 'Checking…' : 'Check scope'}
            </Button>
            <span className="text-xs text-neutral-500">Emails, phone numbers and links are removed first.</span>
          </div>
        </form>
      )}

      {error && (
        <p role="alert" className="mt-4 border-l-2 border-ink bg-neutral-100 px-3 py-2 text-sm">
          {error}
        </p>
      )}

      {pending && (
        <div className="mt-5 rounded-xl border border-neutral-300 p-4" aria-label="Scope check result">
          {pending.flags.length === 0 ? (
            <>
              <p className="text-sm font-medium">Nothing in this message goes beyond what was agreed.</p>
              <p className="mt-1 text-sm text-neutral-500">If you expected something to be flagged, check you pasted the whole message.</p>
            </>
          ) : (
            <>
              <p className="text-sm font-medium">
                {pending.flags.length === 1 ? '1 request goes' : `${pending.flags.length} requests go`} beyond the agreement.
              </p>
              <div className="mt-3">
                <Flags flags={pending.flags} labelOf={labelOf} />
              </div>
            </>
          )}
          <label className="mt-4 flex flex-wrap items-center gap-2 text-sm">
            <span className="font-medium">Date the client wrote it</span>
            <input
              type="date"
              value={received}
              max={todayDay()}
              onChange={(e) => setReceived(e.target.value)}
              className="rounded-lg border border-neutral-300 bg-white px-2 py-1 text-sm"
            />
            <span className="text-xs text-neutral-500">Kept with the check. Change it if the message came earlier.</span>
          </label>
          {!isValidReceivedDay(received) && (
            <p role="alert" className="mt-2 border-l-2 border-ink pl-2 text-xs">
              Choose a real date that is not in the future.
            </p>
          )}
          <div className="mt-4 flex gap-2">
            <Button variant="primary" size="sm" onClick={keep} disabled={!isValidReceivedDay(received)}>
              Keep this check
            </Button>
            <Button size="sm" onClick={discard}>
              Discard
            </Button>
          </div>
        </div>
      )}

      {checks.length > 0 && (
        <div className="mt-6 border-t border-neutral-100 pt-4">
          <h3 className="eyebrow mb-3">Checks kept</h3>
          <ol className="space-y-4">
            {checks.map((c) => (
              <li key={c.id} className="rounded-xl border border-neutral-200 p-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="text-sm font-medium">Message of {dayOf(c.received_on)}</p>
                    <p className="mt-0.5 text-xs text-neutral-500">Recorded {dateOf(c.at)}</p>
                  </div>
                  <Button
                    variant="link"
                    size="sm"
                    onClick={() => {
                      if (window.confirm('Remove this check? The brief itself is not affected.')) onRemove(c.id)
                    }}
                  >
                    Remove check
                  </Button>
                </div>
                <div className="mt-3">
                  {c.flags.length === 0 ? (
                    <p className="text-sm text-neutral-600">Nothing beyond the agreement.</p>
                  ) : (
                    <>
                      <p className="mb-2 text-xs text-neutral-500">{c.flags.map((f) => flagLine(f, labelOf)).join(' · ')}</p>
                      <Flags flags={c.flags} labelOf={labelOf} />
                    </>
                  )}
                </div>
              </li>
            ))}
          </ol>
        </div>
      )}
    </section>
  )
}
