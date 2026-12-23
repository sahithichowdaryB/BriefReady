import { useState } from 'react'
import { Button } from '../widgets'
import { buildEmail, type EmailSource } from '../lib/email'
import { useCopy } from '../lib/useCopy'
import { refineEmail } from '../lib/api'

export function ClarificationEmail({ brief }: { brief: EmailSource }) {
  const draft = buildEmail(brief)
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
      const revised = await refineEmail(body, instruction.trim())
      setBefore(body)
      setTyped(revised)
      setInstruction('')
    } catch (err) {
      setRefineError(err instanceof Error ? err.message : 'Could not rewrite the email')
    } finally {
      setRefining(false)
    }
  }
  const mailto = `mailto:?subject=${encodeURIComponent(draft.subject)}&body=${encodeURIComponent(body)}`

  return (
    <section data-tour="email" aria-label="Email to the client" className="card p-5">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h2 className="eyebrow">Email to the client</h2>
        <div className="flex gap-2">
          <Button variant="primary" size="sm" onClick={copy}>
            {label('Copy email')}
          </Button>
          <Button size="sm" href={mailto}>
            Open in mail app
          </Button>
        </div>
      </div>
      <p className="mb-2 text-sm">
        <span className="text-neutral-500">Subject: </span>
        {draft.subject}
      </p>
      <label>
        <span className="sr-only">Email text</span>
        <textarea
          value={body}
          onChange={(e) => setTyped(e.target.value)}
          rows={14}
          className="input resize-y p-4 leading-relaxed"
        />
      </label>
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
