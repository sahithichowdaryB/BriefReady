import { useState } from 'react'
import { Button } from '../widgets'
import { buildEmail, type EmailSource } from '../lib/email'
import { useCopy } from '../lib/useCopy'
import { refineEmail } from '../lib/api'
import { hideLink, showLink } from '../lib/clientLink'
import { dayOf } from '../lib/replies'
import type { Ask } from '../types/brief'
import type { SampleText } from '../lib/samples'
import { tried } from '../lib/tried'
import { RecordAsk } from './RecordAsk'
import { SampleChips } from './SampleChips'

interface Props {
  brief: EmailSource
  /** The days already recorded, and how to record another. */
  asked: Ask[]
  onAsk: (ask: Ask) => void
  /** The address of the open client link, if there is one. */
  link?: string | null
  /** Ready-made ways to reword it, for the demo. */
  samples?: SampleText[]
}

export function ClarificationEmail({ brief, asked, onAsk, link = null, samples }: Props) {
  const [recording, setRecording] = useState(false)
  const draft = buildEmail(brief, link)
  // null until the freelancer types in the box: until then the text follows the brief.
  const [typed, setTyped] = useState<string | null>(null)
  const { copy: copyToClipboard, label } = useCopy()
  const [instruction, setInstruction] = useState('')
  const [refining, setRefining] = useState(false)
  const [refineError, setRefineError] = useState<string | null>(null)
  const [before, setBefore] = useState<string | null>(null)

  if (!draft) return null

  const body = typed ?? draft.body
  const stale = typed !== null && typed !== draft.body

  const copy = async () => {
    await copyToClipboard(`Subject: ${draft.subject}\n\n${body}`)
  }
  const refine = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!instruction.trim() || refining) return
    setRefining(true)
    setRefineError(null)
    try {
      const sent = hideLink(body, link)
      const revised = showLink(await refineEmail(sent, instruction.trim()), link, sent !== body)
      setBefore(body)
      setTyped(revised)
      setInstruction('')
      tried('refine')
    } catch (err) {
      setRefineError(err instanceof Error ? err.message : 'Could not rewrite the email')
    } finally {
      setRefining(false)
    }
  }
  const askable = brief.items.filter((i) => i.question).map((i) => ({ field: i.field, label: i.field_label }))
  const lastAsked = asked.reduce((latest, a) => (a.sent_on > latest ? a.sent_on : latest), '')
  const mailto = `mailto:?subject=${encodeURIComponent(draft.subject)}&body=${encodeURIComponent(body)}`

  return (
    <section data-tour="email" aria-label="Email to the client" className="card flex h-full flex-col p-5">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h2 className="eyebrow">Email to the client</h2>
        <div className="flex flex-wrap gap-2">
          <Button variant="primary" size="sm" onClick={copy}>
            {label('Copy email')}
          </Button>
          <Button size="sm" onClick={() => setRecording((r) => !r)} disabled={askable.length === 0} aria-expanded={recording}>
            Record that I asked
          </Button>
          <Button size="sm" href={mailto}>
            Open in mail app
          </Button>
        </div>
      </div>
      {recording && <RecordAsk askable={askable} onAsk={onAsk} onClose={() => setRecording(false)} />}
      {lastAsked && !recording && (
        <p role="status" className="mb-3 rounded-lg bg-neutral-100 px-3 py-2 text-xs">
          You recorded asking on {dayOf(lastAsked)}.
        </p>
      )}
      <p className="mb-2 text-sm">
        <span className="text-neutral-500">Subject: </span>
        {draft.subject}
      </p>
      <label className="flex flex-1 flex-col">
        <span className="sr-only">Email text</span>
        <textarea
          value={body}
          onChange={(e) => setTyped(e.target.value)}
          rows={14}
          className="input flex-1 resize-y p-4 leading-relaxed"
        />
      </label>
      {samples && (
        <div className="mt-3">
          <SampleChips name="Ways to change the email" samples={samples} current={instruction} onPick={setInstruction} disabled={refining} />
        </div>
      )}
      <form onSubmit={refine} className="mt-3 flex flex-wrap items-center gap-2">
        <label className="min-w-0 flex-1">
          <span className="sr-only">How should the email change?</span>
          <input
            value={instruction}
            onChange={(e) => setInstruction(e.target.value)}
            maxLength={300}
            placeholder="Change it: make it shorter and friendlier"
            className="input"
          />
        </label>
        <Button size="sm" type="submit" disabled={refining || !instruction.trim()}>
          {refining ? 'Rewriting…' : 'Refine'}
        </Button>
        {before !== null && (
          <Button
            variant="link-strong"
            size="sm"
            onClick={() => {
              setTyped(before)
              setBefore(null)
            }}
          >
            Undo
          </Button>
        )}
      </form>
      {refineError && (
        <p role="alert" className="mt-2 border-l-2 border-ink pl-2 text-xs">
          {refineError}
        </p>
      )}
      {stale && (
        <p className="mt-2 border-l-2 border-ink pl-2 text-xs">
          You edited this text, so changes to the brief no longer update it.{' '}
          <Button variant="link-strong" size="sm" onClick={() => setTyped(null)}>
            Rebuild it from the brief
          </Button>
        </p>
      )}
    </section>
  )
}
