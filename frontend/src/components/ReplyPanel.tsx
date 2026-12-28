import { useEffect, useRef, useState } from 'react'
import { Button } from '../widgets'
import { useBusy } from '../lib/useBusy'
import { reconcile } from '../lib/api'
import { dateOf, dayOf, isValidReceivedDay, receivedOn, todayDay } from '../lib/replies'
import { randomHex } from '../lib/random'
import { redact } from '../lib/redact'
import type { Label, OpenField, Reply, ReplyAnswer } from '../types/brief'
import type { SampleText } from '../lib/samples'
import { LabelBadge } from './LabelBadge'
import { SampleChips } from './SampleChips'

/** Answers the client gave through a link, not dealt with yet. */
export interface Incoming {
  linkId: string
  /** The day they answered (YYYY-MM-DD). */
  day: string
  answers: { question: string; answer: string | null }[]
  /** The same as one reply text, and which of its lines are our questions. */
  text: string
  ours: string[]
}

/** Each question with what the client answered. */
function LinkAnswers({ answers }: { answers: Incoming['answers'] }) {
  return (
    <dl className="mt-3 space-y-3 text-sm">
      {answers.map((a, n) => (
        <div key={n}>
          <dt className="text-neutral-600">{a.question}</dt>
          <dd className={`mt-0.5 break-words whitespace-pre-wrap ${a.answer ? 'font-medium' : 'text-neutral-500 italic'}`}>{a.answer ?? 'Left blank'}</dd>
        </div>
      ))}
    </dl>
  )
}

interface Props {
  templateId: string
  openFields: OpenField[]
  labelOf: (field: string) => string
  replies: Reply[]
  onApply: (reply: Reply) => void
  onRemove: (id: string) => void
  /** Answers that came in through a client link. */
  incoming?: Incoming | null
  /** Answers from a link that were put aside without applying them. */
  aside?: Incoming[]
  /** Put answers aside, or (false) bring them back. */
  onAside?: (linkId: string, aside: boolean) => Promise<void>
  /** The user corrected the day a reply was received. */
  onChangeDate: (id: string, day: string) => void
  /** Text to start with, for the product tour. */
  initialText?: string
  /** What finds the answers in a reply. The real one asks the model; the product tour supplies a stand-in. */
  findAnswers?: typeof reconcile
  /** Made-up replies to try, for the demo. */
  samples?: SampleText[]
  /** Inside a card that already has a title. */
  inCard?: boolean
}

const MARK: Record<'confirmed' | 'unclear', string> = {
  confirmed: 'bg-ink text-white',
  unclear: 'bg-neutral-300 text-ink',
}

/** A reply's text with the words behind each applied answer highlighted. */
function ReplyText({ text, answers }: { text: string; answers: ReplyAnswer[] }) {
  const spans = answers
    .flatMap((a) => a.evidence.map((e) => ({ start: e.start, end: e.end, label: a.label })))
    .sort((a, b) => a.start - b.start)
  const parts: React.ReactNode[] = []
  let cursor = 0
  for (const s of spans) {
    if (s.start < cursor) continue
    parts.push(text.slice(cursor, s.start))
    parts.push(
      <mark key={s.start} className={`rounded px-1 py-0.5 font-medium ${MARK[s.label]}`}>
        {text.slice(s.start, s.end)}
      </mark>,
    )
    cursor = s.end
  }
  parts.push(text.slice(cursor))
  return <p className="text-sm leading-7 whitespace-pre-wrap">{parts}</p>
}

interface Pending {
  /** The redacted reply that was sent: the answers' offsets index into this text. */
  text: string
  answers: ReplyAnswer[]
  /** The client link it came through, if it was not pasted. */
  linkId?: string
}

/**
 * Paste the client's reply to your questions. BriefReady finds which open decisions it answers and
 * proposes them, each with the client's own words; you choose which to apply. Nothing changes until you do.
 */
export function ReplyPanel({ templateId, openFields, labelOf, replies, onApply, onRemove, incoming = null, aside = [], onAside, onChangeDate, initialText = '', findAnswers = reconcile, samples, inCard = false }: Props) {
  const [text, setText] = useState(initialText)
  const [loading, setLoading] = useState(false)
  // The product tour supplies its own answer finder and has its own way of showing that it is working.
  useBusy(loading && findAnswers === reconcile, 'Reading the client’s reply…', true)
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState<Pending | null>(null)
  const [picked, setPicked] = useState<Set<string>>(new Set())
  // The day the client wrote the reply: today unless they replied earlier.
  const [received, setReceived] = useState(() => todayDay())

  // Whether the last press was on the answers from a link, rather than on the paste box.
  const [fromLink, setFromLink] = useState(false)
  const outcomeRef = useRef<HTMLDivElement>(null)
  const real = findAnswers === reconcile
  useEffect(() => {
    // The product tour does its own scrolling.
    if (!real || (!pending && !error)) return
    outcomeRef.current?.focus({ preventScroll: true })
    outcomeRef.current?.scrollIntoView({ block: 'start' })
  }, [pending, error, real])

  const stateOf = (field: string) => openFields.find((o) => o.field === field)?.label ?? 'missing'

  const find = async (from: Incoming | null) => {
    if (loading || !(from ? from.text : text).trim()) return
    setFromLink(from !== null)
    setLoading(true)
    setError(null)
    setPending(null)
    try {
      const { text: redacted } = redact(from ? from.text : text)
      const answers = await findAnswers(redacted, templateId, openFields, from?.ours)
      setPending({ text: redacted, answers, linkId: from?.linkId })
      if (from) setReceived(from.day)
      setPicked(new Set(answers.map((a) => a.field)))
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong.')
    } finally {
      setLoading(false)
    }
  }

  const apply = () => {
    if (!pending) return
    const answers = pending.answers.filter((a) => picked.has(a.field)).map((a) => ({ ...a, from: stateOf(a.field) }))
    if (answers.length === 0 || !isValidReceivedDay(received)) return
    onApply({ id: randomHex(8), at: new Date().toISOString(), received_on: received, text: pending.text, answers, ...(pending.linkId ? { link_id: pending.linkId } : {}) })
    if (!pending.linkId) setText('')
    setPending(null)
    setReceived(todayDay())
  }

  // Discarding throws the answers away along with the reply they were found in.
  // Answers from a link stay listed until they are applied or put aside.
  const discard = () => {
    if (!pending?.linkId) setText('')
    setPending(null)
    setError(null)
    setReceived(todayDay())
  }

  const setAside = async (linkId: string, away: boolean) => {
    setFromLink(true)
    setLoading(true)
    setError(null)
    try {
      await onAside?.(linkId, away)
      setPending(null)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong.')
    } finally {
      setLoading(false)
    }
  }

  const toggle = (field: string) =>
    setPicked((current) => {
      const next = new Set(current)
      if (!next.delete(field)) next.add(field)
      return next
    })

  // What came of the last press: shown under the button that was pressed, and scrolled to.
  const outcome = (error || pending) && (
    <div ref={outcomeRef} tabIndex={-1} className="scroll-mt-24 outline-none">
      {error && (
        <p role="alert" className="mt-4 border-l-2 border-ink bg-neutral-100 px-3 py-2 text-sm">
          {error}
        </p>
      )}

      {pending && (
        <div className="mt-5 rounded-xl border border-neutral-300 p-4" aria-label="Answers found">
          {pending.answers.length === 0 ? (
            <>
              <p className="text-sm font-medium">{pending.linkId ? 'None of these answers settles an open decision.' : 'This reply does not answer any unsettled decision.'}</p>
              <p className="mt-1 text-sm text-neutral-500">
                {pending.linkId
                  ? 'Nothing was changed. They may be too short or vague to settle anything. If you know what the client meant, press Edit on that decision in the draft brief and set it yourself.'
                  : 'Nothing was changed. If you expected answers, check you pasted the whole reply.'}
              </p>
              <Button size="sm" className="mt-3" onClick={() => setPending(null)}>
                Close
              </Button>
            </>
          ) : (
            <>
              <p className="text-sm font-medium">
                {pending.answers.length === 1 ? '1 answer found' : `${pending.answers.length} answers found`}. Choose what to apply.
              </p>
              <ul className="mt-3 space-y-3">
                {pending.answers.map((a) => (
                  <li key={a.field} className="flex items-start gap-3">
                    <input
                      type="checkbox"
                      checked={picked.has(a.field)}
                      onChange={() => toggle(a.field)}
                      aria-label={`Apply the answer for ${labelOf(a.field)}`}
                      className="mt-1 size-4 shrink-0 accent-ink"
                    />
                    <div className="min-w-0 text-sm">
                      <p className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold">{labelOf(a.field)}</span>
                        <LabelBadge label={stateOf(a.field) as Label} />
                        <span aria-hidden="true">→</span>
                        <LabelBadge label={a.label} />
                      </p>
                      <p className="mt-1 text-neutral-700">{a.summary}</p>
                      {a.evidence.map((e) => (
                        <p key={e.start} className="mt-1 border-l-2 border-neutral-400 pl-3 text-neutral-700 italic">
                          Client wrote: “{e.quote}”
                        </p>
                      ))}
                      {a.ambiguity && <p className="mt-1 text-xs text-neutral-500">Still open: {a.ambiguity}</p>}
                    </div>
                  </li>
                ))}
              </ul>
              <label className="mt-4 flex flex-wrap items-center gap-2 text-sm">
                <span className="font-medium">Date the client replied</span>
                <input
                  type="date"
                  value={received}
                  max={todayDay()}
                  onChange={(e) => setReceived(e.target.value)}
                  className="rounded-lg border border-neutral-300 bg-white px-2 py-1 text-sm"
                />
                <span className="text-xs text-neutral-500">Kept with each answer. Change it if they replied earlier.</span>
              </label>
              {!isValidReceivedDay(received) && (
                <p role="alert" className="mt-2 border-l-2 border-ink pl-2 text-xs">
                  Choose a real date that is not in the future.
                </p>
              )}
              <div className="mt-4 flex gap-2">
                <Button variant="primary" size="sm" onClick={apply} disabled={picked.size === 0 || !isValidReceivedDay(received)} data-tour="apply-answers">
                  {picked.size === 1 ? 'Apply 1 answer' : `Apply ${picked.size} answers`}
                </Button>
                <Button size="sm" onClick={discard}>
                  Discard
                </Button>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  )

  return (
    <div className={inCard ? '' : 'card p-5'}>
      {!inCard && <h2 className="eyebrow">Client's reply</h2>}

      {incoming && (
        <section aria-label="Answers from your client link" className="mt-3 rounded-xl border-2 border-accent bg-accent-soft p-4">
          <h3 className="text-sm font-semibold">Your client answered through the link on {dayOf(incoming.day)}</h3>
          <p className="mt-1 text-xs text-neutral-600">
            {openFields.length > 0
              ? 'To settle decisions with these answers, press Match to open decisions, then apply the ones you want.'
              : 'Every decision is already settled, so there is nothing to apply. Put them aside once you have read them.'}
          </p>
          <LinkAnswers answers={incoming.answers} />
          <div className="mt-4 flex flex-wrap items-center gap-3">
            {openFields.length > 0 && (
              <Button variant="primary" size="sm" onClick={() => void find(incoming)} disabled={loading}>
                {loading ? 'Reading…' : 'Match to open decisions'}
              </Button>
            )}
            <Button size="sm" onClick={() => void setAside(incoming.linkId, true)} disabled={loading}>
              Put aside without applying
            </Button>
          </div>
        </section>
      )}

      {fromLink && outcome}

      {openFields.length === 0 && !pending ? (
        <p className="mt-3 text-sm text-neutral-500">Every decision is settled, so there is nothing left for a reply to answer.</p>
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault()
            void find(null)
          }}
          className="mt-3"
        >
          <p className="max-w-3xl text-sm text-neutral-600">
            When the client answers your questions, paste their reply. BriefReady finds which unsettled decisions it answers
            and shows you their exact words. Nothing changes until you apply it.
          </p>
          {samples && (
            <div className="mt-3">
              <SampleChips name="Sample replies" samples={samples} current={text} onPick={setText} disabled={loading} />
            </div>
          )}
          <label className="mt-3 block">
            <span className="sr-only">The client's reply</span>
            <textarea
              data-tour="reply-box"
              value={text}
              onChange={(e) => setText(e.target.value)}
              rows={5}
              placeholder="Paste the client's reply here."
              className="input resize-y border-dashed p-3 leading-relaxed"
            />
          </label>
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <Button type="submit" variant="primary" disabled={loading || !text.trim()} data-tour="find-answers">
              {loading ? 'Reading…' : 'Find answers'}
            </Button>
            <span className="text-xs text-neutral-500">Emails, phone numbers and links are removed first.</span>
          </div>
        </form>
      )}

      {!fromLink && outcome}

      {aside.length > 0 && (
        <div className="mt-6 border-t border-neutral-100 pt-4">
          <h3 className="eyebrow mb-3">Put aside, not applied</h3>
          <ul className="space-y-4">
            {aside.map((a) => (
              <li key={a.linkId} className="rounded-xl border border-neutral-200 p-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <p className="text-sm font-medium">Answers through your link, {dayOf(a.day)}</p>
                  <Button size="sm" onClick={() => void setAside(a.linkId, false)} disabled={loading}>
                    Use these answers
                  </Button>
                </div>
                <LinkAnswers answers={a.answers} />
              </li>
            ))}
          </ul>
        </div>
      )}

      {replies.length > 0 && (
        <div className="mt-6 border-t border-neutral-100 pt-4">
          <h3 className="eyebrow mb-3">Replies applied</h3>
          <ol className="space-y-4">
            {replies.map((r) => (
              <li key={r.id} className="rounded-xl border border-neutral-200 p-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="text-sm font-medium">Reply of {dayOf(receivedOn(r))}</p>
                    <p className="mt-0.5 text-xs text-neutral-500">Recorded {dateOf(r.at)}</p>
                  </div>
                  <Button
                    variant="link"
                    size="sm"
                    onClick={() => {
                      if (window.confirm('Remove this reply? The decisions it settled go back to how they were.')) onRemove(r.id)
                    }}
                  >
                    Remove reply
                  </Button>
                </div>
                <p className="mt-1 text-xs text-neutral-500">
                  Settled or moved on: {r.answers.map((a) => labelOf(a.field)).join(', ')}
                </p>
                <label className="mt-2 flex flex-wrap items-center gap-2 text-xs text-neutral-600">
                  <span>Date received</span>
                  <input
                    type="date"
                    value={receivedOn(r)}
                    max={todayDay()}
                    onChange={(e) => isValidReceivedDay(e.target.value) && onChangeDate(r.id, e.target.value)}
                    className="rounded-lg border border-neutral-300 bg-white px-2 py-1 text-xs"
                  />
                </label>
                <div className="mt-3">
                  <ReplyText text={r.text} answers={r.answers} />
                </div>
              </li>
            ))}
          </ol>
        </div>
      )}
    </div>
  )
}
