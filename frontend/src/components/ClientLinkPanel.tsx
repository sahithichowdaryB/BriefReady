import { useState } from 'react'
import { Button } from '../widgets'
import { answeredOn, linkUrl, sameQuestions, sampleLinkUrl, stateOf } from '../lib/clientLink'
import { closeLink, createLink } from '../lib/links'
import { dateOf, dayOf } from '../lib/replies'
import { useCopy } from '../lib/useCopy'
import type { ClientLink, LinkQuestion } from '../types/brief'

interface Props {
  briefId: string
  topic: string
  /** What a new link would ask. */
  questions: LinkQuestion[]
  /** Newest first. */
  links: ClientLink[]
  ready: boolean
  problem: { message: string; notSetUp: boolean } | null
  /** Answers have come in that are neither applied nor put aside. */
  waiting: boolean
  /** In the demo, the client's page opens with sample answers on offer. */
  demo: boolean
  onChanged: () => Promise<void>
  onMade: () => void
  onSeeAnswers: () => void
}

/** Make, copy and turn off the link where the client answers. BriefReady never sends it: the user does. */
export function ClientLinkPanel({ briefId, topic, questions, links, ready, problem, waiting, demo, onChanged, onMade, onSeeAnswers }: Props) {
  const [working, setWorking] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const { copy, label } = useCopy()

  const newest = links[0]
  const state = newest ? stateOf(newest) : null
  const url = newest && state === 'open' ? linkUrl(window.location.origin, newest.token) : null

  const run = async (action: () => Promise<void>, done?: () => void) => {
    if (working) return
    setWorking(true)
    setError(null)
    try {
      await action()
      await onChanged()
      done?.()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Something went wrong. Please try again.')
    } finally {
      setWorking(false)
    }
  }
  const make = () => run(() => createLink(briefId, topic, questions), onMade)

  return (
    <section id="client-link" aria-label="Client link" className="card scroll-mt-20 p-5">
      <h2 className="eyebrow">Client link</h2>
      <p className="mt-2 max-w-3xl text-sm text-neutral-600">
        Give the client a page where they answer your questions, with no account. They see only the questions, never this brief. You send the
        link yourself, and nothing changes here until you apply their answers.
      </p>

      {problem?.notSetUp ? (
        <p role="status" className="mt-3 border-l-2 border-ink pl-2 text-sm">
          {problem.message} You can still send the email and paste the reply.
        </p>
      ) : !ready ? (
        <p className="mt-3 text-sm text-neutral-500">
          {problem ? problem.message : 'Loading…'}{' '}
          {problem && (
            <Button variant="link-strong" onClick={() => void onChanged()}>
              Try again
            </Button>
          )}
        </p>
      ) : url && newest ? (
        <>
          <label className="mt-4 block">
            <span className="sr-only">Link for the client</span>
            <input readOnly value={url} onFocus={(e) => e.target.select()} className="input" />
          </label>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <Button variant="primary" size="sm" onClick={() => copy(url)}>
              {label('Copy link')}
            </Button>
            <Button size="sm" href={demo && newest ? sampleLinkUrl(window.location.origin, newest.token) : url} target="_blank" rel="noopener noreferrer">
              Open the client's page
            </Button>
            <Button
              size="sm"
              disabled={working}
              onClick={() => {
                if (window.confirm('Turn this link off? Anyone who opens it will no longer be able to answer.')) void run(() => closeLink(newest.id))
              }}
            >
              Turn off
            </Button>
          </div>
          <p role="status" className="mt-3 text-xs text-neutral-600">
            Waiting for answers to {newest.questions.length === 1 ? '1 question' : `${newest.questions.length} questions`}. Works once, until {dateOf(newest.expires_at)}. It is in the
            email above too.
          </p>
          {questions.length > 0 && !sameQuestions(questions, newest.questions) && (
            <p className="mt-2 border-l-2 border-ink pl-2 text-xs">
              Your questions have changed since you made this link.{' '}
              <Button
                variant="link-strong"
                size="sm"
                disabled={working}
                onClick={() => {
                  if (window.confirm('Make a new link? The one you have now stops working.')) void make()
                }}
              >
                Make a new link
              </Button>
            </p>
          )}
        </>
      ) : (
        <>
          {newest && (
            <p role="status" className="mt-3 rounded-lg bg-neutral-100 px-3 py-2 text-sm">
              {state === 'answered' ? `Your client answered on ${dayOf(answeredOn(newest))}.` : state === 'expired' ? `Your last link expired on ${dateOf(newest.expires_at)}.` : 'Your last link is turned off.'}{' '}
              {state === 'answered' && (
                <Button variant="link-strong" onClick={onSeeAnswers}>
                  See the answers
                </Button>
              )}
            </p>
          )}
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <Button variant={waiting ? 'secondary' : 'primary'} size="sm" onClick={() => void make()} disabled={working || questions.length === 0}>
              {working ? 'Making the link…' : newest ? 'Make a new link' : 'Create client link'}
            </Button>
            {questions.length === 0 && <span className="text-xs text-neutral-500">There is nothing left to ask.</span>}
          </div>
        </>
      )}

      {error && (
        <p role="alert" className="mt-3 border-l-2 border-ink pl-2 text-sm">
          {error}
        </p>
      )}
    </section>
  )
}
