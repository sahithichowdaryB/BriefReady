import { useState } from 'react'
import { forgetTried } from '../lib/tried'
import { Button } from '../widgets'
import { useBusy } from '../lib/useBusy'
import { supabase } from '../lib/supabase'
import { Brick, LooseBricks } from './Bricks'
import { LabelBadge } from './LabelBadge'
import { Logo } from './Logo'

/** Say what went wrong in plain words, from Supabase's error code. Its own wording is never shown. */
function explain(error: { code?: string; message: string }): string {
  console.error('Sign-in failed:', error.code, error.message)
  switch (error.code) {
    case 'invalid_credentials':
      return 'That email and password do not match.'
    case 'email_not_confirmed':
      return 'Please confirm your email address first, using the link we sent you.'
    case 'over_email_send_rate_limit':
    case 'over_request_rate_limit':
      return 'Too many attempts for now. Please wait a little and try again.'
    default:
      return 'That did not work. Please try again in a moment.'
  }
}

function explainDemo(error: { code?: string; message: string }): string {
  console.error('Demo sign-in failed:', error.code, error.message)
  return error.code === 'over_request_rate_limit'
    ? 'A lot of demos have been started from your network just now. Please wait a few minutes, then retry.'
    : 'The demo could not start just now. Please retry in a moment.'
}

const POINTS = [
  { label: 'confirmed', text: 'Stated in the request, quoted word for word.' },
  { label: 'unclear', text: 'Mentioned, but not settled.' },
  { label: 'missing', text: 'Never addressed. It becomes a question.' },
] as const

/** The front door: one button into a private demo, and a quiet way in for an existing account. */
export function AuthPage() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [signingIn, setSigningIn] = useState(false)
  const [busy, setBusy] = useState(false)
  useBusy(busy, 'Please wait…')
  const [demoError, setDemoError] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  const startDemo = async () => {
    if (!supabase) return
    setDemoError(null)
    setBusy(true)
    // A new anonymous user each time: nobody shares a workspace, and there is no password to type.
    forgetTried()
    const { error: failure } = await supabase.auth
      .signInAnonymously()
      .catch((e: Error) => ({ error: { code: undefined, message: e.message } }))
    setBusy(false)
    if (failure) setDemoError(explainDemo(failure))
  }

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!supabase) return
    setError(null)
    setNotice(null)
    setBusy(true)
    const { error: failure } = await supabase.auth.signInWithPassword({ email: email.trim(), password })
    setBusy(false)
    if (failure) setError(explain(failure))
  }

  const sendResetLink = async () => {
    if (!supabase) return
    setError(null)
    setNotice(null)
    if (!email.trim()) return setError('Enter your email address first.')
    setBusy(true)
    const { error: failure } = await supabase.auth.resetPasswordForEmail(email.trim(), {
      redirectTo: `${window.location.origin}/reset-password`,
    })
    setBusy(false)
    if (failure) return setError(explain(failure))
    // The same message whether or not the address has an account.
    setNotice(`If ${email.trim()} has an account, we have sent a link to choose a new password.`)
  }

  return (
    <div className="grid min-h-screen lg:grid-cols-[1.1fr_1fr]">
      <aside className="on-dark relative hidden flex-col justify-between overflow-hidden bg-neutral-950 p-12 text-white lg:flex">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-[0.06] [background-image:radial-gradient(circle,#fff_9px,transparent_9.7px)] [background-size:36px_36px]"
        />
        <LooseBricks />
        {/* The three labels as a pile, each brick dropping onto the last. Only where there is room beside the text. */}
        <div aria-hidden="true" className="pointer-events-none absolute right-10 bottom-24 hidden flex-col xl:flex">
          <Brick tone="green" size={104} symbol="✓" className="brick-drop z-30 -mb-[52px]" style={{ animationDelay: '0.9s' }} />
          <Brick tone="yellow" size={104} symbol="?" className="brick-drop z-20 -mb-[52px]" style={{ animationDelay: '0.5s' }} />
          <Brick tone="grey" size={104} symbol="–" className="brick-drop z-10" style={{ animationDelay: '0.1s' }} />
        </div>

        <Logo tone="light" size={36} className="relative" />

        <div className="relative max-w-md">
          <h2 className="text-4xl leading-tight font-semibold tracking-tight text-balance">
            Know exactly what the client said.
            <span className="block bg-gradient-to-r from-[#ffc52e] to-aqua bg-clip-text text-transparent">And what they never did.</span>
          </h2>
          <p className="mt-5 text-neutral-300">
            Paste a client's request. BriefReady labels every requirement and traces it back to their own words, so a
            guess never becomes part of the brief.
          </p>

          <ul className="stagger mt-10 space-y-4">
            {POINTS.map((p) => (
              <li key={p.label} className="flex items-center gap-4 rounded-2xl border-2 border-white/20 bg-neutral-950 px-4 py-3">
                <LabelBadge label={p.label} onDark />
                <span className="text-sm text-neutral-300">{p.text}</span>
              </li>
            ))}
          </ul>
        </div>

        <p className="relative text-xs text-neutral-400">Built for freelancers and small studios.</p>
      </aside>

      <main className="flex flex-col justify-center px-5 py-12 sm:px-12">
        <div className="card page-in mx-auto w-full max-w-md p-6 sm:p-8">
          <Logo size={34} className="mb-10 lg:hidden" />

          <h1 className="text-3xl font-semibold tracking-tight">Turn a client's message into a brief</h1>
          <p className="mt-3 text-sm leading-6 text-neutral-600">
            See what the client confirmed, what is unclear and what they never said, each traced to their own words.
          </p>

          <Button variant="primary" block className="mt-8 !py-3.5 !text-base" onClick={startDemo} disabled={busy}>
            {busy && !signingIn ? 'Starting the demo…' : demoError ? 'Retry the demo' : 'Try the demo'}
          </Button>
          <p className="mt-3 text-center text-xs text-neutral-500">
            No account and nothing to type. You get a private workspace that only your browser can open.
          </p>
          {demoError && (
            <p role="alert" className="mt-4 border-l-2 border-ink bg-neutral-100 px-3 py-2 text-sm">
              {demoError}
            </p>
          )}

          <p className="mt-10 text-center">
            <Button variant="link" size="sm" onClick={() => setSigningIn((open) => !open)} aria-expanded={signingIn}>
              Sign in
            </Button>
          </p>

          {signingIn && (
            <form onSubmit={submit} className="mt-4 space-y-4 border-t border-neutral-200 pt-6">
              <label className="block text-sm">
                <span className="mb-1.5 block font-medium">Email</span>
                <input type="email" required autoFocus autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} className="input" />
              </label>
              <label className="block text-sm">
                <span className="mb-1.5 block font-medium">Password</span>
                <input type="password" required autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} className="input" />
              </label>
              {error && (
                <p role="alert" className="border-l-2 border-ink bg-neutral-100 px-3 py-2 text-sm">
                  {error}
                </p>
              )}
              {notice && (
                <p role="status" className="border-l-2 border-ink bg-neutral-100 px-3 py-2 text-sm">
                  {notice}
                </p>
              )}
              <Button type="submit" block disabled={busy}>
                {busy ? 'Please wait…' : 'Sign in'}
              </Button>
              <Button variant="link" size="sm" block onClick={sendResetLink} disabled={busy}>
                Forgot your password?
              </Button>
            </form>
          )}
        </div>
      </main>
    </div>
  )
}
