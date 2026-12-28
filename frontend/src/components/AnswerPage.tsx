import { useEffect, useState } from 'react'
import { Button } from '../widgets'
import { MAX_ANSWER, tokenFrom } from '../lib/clientLink'
import { openLink, sendAnswers, type OpenedLink } from '../lib/links'
import { sampleAnswersFor } from '../lib/sampleAnswers'
import { redact } from '../lib/redact'
import { dateOf } from '../lib/replies'
import { Logo } from './Logo'

const draftKey = (token: string) => `briefready.answers.${token}`

/** What was typed before a refresh. Kept for this tab only, and cleared once it is sent. */
function readDraft(token: string): Record<string, string> {
  try {
    const kept: unknown = JSON.parse(sessionStorage.getItem(draftKey(token)) ?? '{}')
    return kept && typeof kept === 'object' ? (kept as Record<string, string>) : {}
  } catch {
    return {}
  }
}

function keepDraft(token: string, answers: Record<string, string> | null) {
  try {
    if (answers) sessionStorage.setItem(draftKey(token), JSON.stringify(answers))
    else sessionStorage.removeItem(draftKey(token))
  } catch {
    // Storage is off or full: only surviving a refresh is lost.
  }
}

const CLOSED: Record<'answered' | 'closed' | 'expired' | 'unknown', { title: string; text: string }> = {
  answered: { title: 'These questions have been answered', text: 'The answers were sent, and each link takes them once. To add or correct something, write to the person who sent you this link.' },
  closed: { title: 'This link is no longer in use', text: 'It was turned off or replaced by a newer one. Ask the person who sent it for the latest link.' },
  expired: { title: 'This link has expired', text: 'Ask the person who sent it for a new one.' },
  unknown: { title: 'This link does not work', text: 'Part of it may be missing. Try copying the whole link again, or ask the person who sent it for a new one.' },
}

function Message({ title, text, children }: { title: string; text: string; children?: React.ReactNode }) {
  return (
    <div role="status">
      <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
      <p className="mt-3 text-sm leading-6 text-neutral-600">{text}</p>
      {children}
    </div>
  )
}

function Form({ token, link, onDone }: { token: string; link: Extract<OpenedLink, { state: 'open' }>; onDone: (state: 'sent' | keyof typeof CLOSED) => void }) {
  const [answers, setAnswers] = useState(() => readDraft(token))
  const [sending, setSending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const filled = link.questions.filter((q) => answers[q.id]?.trim()).length

  // Only on the address the demo's own button opens, never on a link sent to a client.
  const samples = new URLSearchParams(window.location.search).has('sample') ? sampleAnswersFor(link.questions) : {}
  const fillIn = () => {
    // What was typed stays.
    const next = { ...answers }
    for (const [id, text] of Object.entries(samples)) if (!next[id]?.trim()) next[id] = text
    setAnswers(next)
    keepDraft(token, next)
    setError(null)
  }

  const change = (id: string, value: string) => {
    const next = { ...answers, [id]: value }
    setAnswers(next)
    keepDraft(token, next)
  }

  const send = async (e: React.FormEvent) => {
    e.preventDefault()
    if (sending) return
    if (filled === 0) return setError('Answer at least one question first.')
    setSending(true)
    setError(null)
    try {
      const clean = Object.fromEntries(link.questions.filter((q) => answers[q.id]?.trim()).map((q) => [q.id, redact(answers[q.id].trim()).text]))
      const state = await sendAnswers(token, clean)
      if (state === 'invalid') {
        setError('One of the answers could not be accepted. Try making it shorter.')
        setSending(false)
        return
      }
      keepDraft(token, null)
      onDone(state === 'saved' ? 'sent' : state)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Your answers could not be sent just now. Please try again.')
      setSending(false)
    }
  }

  return (
    <form onSubmit={send}>
      <h1 className="text-2xl font-semibold tracking-tight text-balance">A few questions about your {link.topic || 'project'}</h1>
      <p className="mt-3 text-sm leading-6 text-neutral-600">
        Your answers help the person who sent you this link prepare an accurate quote. Leave blank anything you do not know yet. You can send
        this once, until {dateOf(link.expires_at)}.
      </p>
      {Object.keys(samples).length > 0 && (
        <div className="mt-5 flex flex-wrap items-center gap-3 rounded-xl border border-neutral-300 px-4 py-3">
          <Button size="sm" onClick={fillIn} disabled={sending}>
            Fill in sample answers
          </Button>
          <span className="text-xs text-neutral-600">Only in the demo. This is the page your client would see.</span>
        </div>
      )}
      <ol className="mt-8 space-y-6">
        {link.questions.map((q, n) => (
          <li key={q.id}>
            <label className="block">
              <span className="block text-sm leading-6 font-medium">
                {n + 1}. {q.question}
              </span>
              <textarea
                value={answers[q.id] ?? ''}
                onChange={(e) => change(q.id, e.target.value)}
                rows={2}
                maxLength={MAX_ANSWER}
                disabled={sending}
                className="input mt-2 resize-y"
              />
            </label>
            {(answers[q.id]?.length ?? 0) >= MAX_ANSWER && <p className="mt-1 text-xs text-neutral-600">That is the longest an answer can be ({MAX_ANSWER} characters).</p>}
          </li>
        ))}
      </ol>
      {error && (
        <p role="alert" className="mt-6 border-l-2 border-ink bg-neutral-100 px-3 py-2 text-sm">
          {error}
        </p>
      )}
      <div className="mt-8 flex flex-wrap items-center gap-4">
        <Button type="submit" variant="primary" disabled={sending}>
          {sending ? 'Sending…' : 'Send answers'}
        </Button>
        <span className="text-xs text-neutral-600">
          {filled} of {link.questions.length} answered
        </span>
      </div>
      <p className="mt-6 text-xs leading-5 text-neutral-600">
        Only the person who sent you this link can read your answers. They may use an AI service to sort them. Email addresses, phone numbers and web
        links are removed before anything is sent. This is not a contract.
      </p>
    </form>
  )
}

/** One link, from opening it to having answered. Rebuilt for each token. */
function Answering({ token }: { token: string | null }) {
  const [link, setLink] = useState<OpenedLink | null>(token ? null : { state: 'unknown' })
  const [sent, setSent] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    if (!token) return
    let current = true
    openLink(token)
      .then((opened) => current && setLink(opened))
      .catch((e) => current && setError(e instanceof Error ? e.message : 'This page could not be opened.'))
    return () => {
      current = false
    }
  }, [token, attempt])

  if (sent) return <Message title="Thank you, your answers were sent" text="There is nothing more to do. You can close this page." />
  if (error)
    return (
      <Message title="This page could not be opened" text={error}>
        <Button
          variant="primary"
          className="mt-6"
          onClick={() => {
            setError(null)
            setAttempt((n) => n + 1)
          }}
        >
          Try again
        </Button>
      </Message>
    )
  if (!link) return <p role="status" className="text-sm text-neutral-600">Opening your questions…</p>
  if (link.state !== 'open' || !token) return <Message {...CLOSED[link.state === 'open' ? 'unknown' : link.state]} />
  return (
    <Form
      token={token}
      link={link}
      onDone={(state) => {
        if (state === 'sent') setSent(true)
        else setLink({ state })
        window.scrollTo({ top: 0 })
      }}
    />
  )
}

/** Where a client answers the freelancer's questions: /answer#<token>. No account, and nothing else of the app. */
export function AnswerPage() {
  const [token, setToken] = useState(() => tokenFrom(window.location.hash))
  useEffect(() => {
    document.title = 'Questions about your project'
    // Another link opened in the same tab only changes the part after the #, which does not reload the page.
    const onHash = () => setToken(tokenFrom(window.location.hash))
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [])

  return (
    <main className="mx-auto max-w-2xl px-5 py-10 sm:py-16">
      <Logo size={30} className="mb-6" />
      <div className="card page-in p-6 sm:p-8">
        <Answering key={token} token={token} />
      </div>
    </main>
  )
}
