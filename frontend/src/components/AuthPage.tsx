import { useState } from 'react'
import { Button } from '../widgets'
import { useBusy } from '../lib/useBusy'
import { supabase } from '../lib/supabase'
import { LabelBadge } from './LabelBadge'
import { Logo } from './Logo'

export type AuthMode = 'login' | 'signup'

interface Props {
  mode: AuthMode
  onModeChange: (mode: AuthMode) => void
}

const MIN_PASSWORD = 8

/** Say what went wrong in plain words, from Supabase's error code rather than its wording. */
function explain(error: { code?: string; message: string }): string {
  switch (error.code) {
    case 'invalid_credentials':
      return 'That email and password do not match.'
    case 'email_not_confirmed':
      return 'Please confirm your email address first. We sent you a link when you signed up.'
    case 'weak_password':
      return `Choose a stronger password (at least ${MIN_PASSWORD} characters).`
    case 'over_email_send_rate_limit':
    case 'over_request_rate_limit':
      return 'Too many attempts for now. Please wait a little and try again.'
    case 'signup_disabled':
      return 'Sign-ups are switched off at the moment.'
    default:
      return error.message
  }
}

const POINTS = [
  { label: 'confirmed', text: 'Stated in the request, quoted word for word.' },
  { label: 'unclear', text: 'Mentioned, but not settled.' },
  { label: 'missing', text: 'Never addressed. It becomes a question.' },
] as const

/** The front door: a full-page sign up / log in form beside a short pitch. */
export function AuthPage({ mode, onModeChange }: Props) {
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [busy, setBusy] = useState(false)
  useBusy(busy, 'Please wait…')
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  const signup = mode === 'signup'

  const switchMode = (next: AuthMode) => {
    setError(null)
    setNotice(null)
    setPassword('')
    setConfirm('')
    onModeChange(next)
  }

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!supabase) return
    setError(null)
    setNotice(null)

    if (signup) {
      if (password.length < MIN_PASSWORD) return setError(`Use at least ${MIN_PASSWORD} characters for your password.`)
      if (password !== confirm) return setError('The two passwords do not match.')
    }

    setBusy(true)
    const credentials = { email: email.trim(), password }
    if (signup) {
      const { data, error: failure } = await supabase.auth.signUp({
        ...credentials,
        options: { emailRedirectTo: window.location.origin, data: { full_name: name.trim(), show_tour: true } },
      })
      setBusy(false)
      if (failure) return setError(explain(failure))
      if (data.session) return // signed in straight away: the app opens by itself
      // The same message whether or not the address is already registered.
      setNotice(`We sent a confirmation link to ${credentials.email}. Open it, then come back here to log in.`)
    } else {
      const { error: failure } = await supabase.auth.signInWithPassword(credentials)
      setBusy(false)
      if (failure) return setError(explain(failure))
    }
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
    <div className="grid min-h-screen bg-white lg:grid-cols-[1.1fr_1fr]">
      <aside className="on-dark relative hidden flex-col justify-between overflow-hidden bg-neutral-950 p-12 text-white lg:flex">
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
          <div className="aurora absolute -top-32 -left-24 size-[28rem] rounded-full bg-accent/40 blur-3xl" />
          <div className="aurora absolute -right-28 bottom-0 size-[26rem] rounded-full bg-aqua/20 blur-3xl [animation-delay:-8s]" />
        </div>
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-[0.07] [background-image:linear-gradient(#fff_1px,transparent_1px),linear-gradient(90deg,#fff_1px,transparent_1px)] [background-size:44px_44px]"
        />

        <Logo tone="light" size={36} className="relative" />

        <div className="relative max-w-md">
          <h2 className="text-4xl leading-tight font-semibold tracking-tight text-balance">
            Know exactly what the client said.
            <span className="block bg-gradient-to-r from-accent via-violet-300 to-aqua bg-clip-text text-transparent">And what they never did.</span>
          </h2>
          <p className="mt-5 text-neutral-400">
            Paste a client's request. BriefReady labels every requirement and traces it back to their own words, so a
            guess never becomes part of the brief.
          </p>

          <ul className="stagger mt-10 space-y-4">
            {POINTS.map((p) => (
              <li key={p.label} className="flex items-center gap-4 rounded-2xl border border-white/10 bg-white/[0.04] px-4 py-3 backdrop-blur-sm">
                <LabelBadge label={p.label} onDark />
                <span className="text-sm text-neutral-300">{p.text}</span>
              </li>
            ))}
          </ul>
        </div>

        <p className="relative text-xs text-neutral-500">Built for freelancers and small studios.</p>
      </aside>

      <main className="flex flex-col justify-center bg-[radial-gradient(800px_400px_at_100%_0%,rgb(109_94_252/0.08),transparent_60%)] px-6 py-12 sm:px-16">
        <div className="page-in mx-auto w-full max-w-sm">
          <Logo size={34} className="mb-10 lg:hidden" />

          <h1 className="text-3xl font-semibold tracking-tight">{signup ? 'Create your account' : 'Welcome back'}</h1>
          <p className="mt-2 text-sm text-neutral-500">
            {signup
              ? 'Create an account to analyse client requests and keep your briefs.'
              : 'Log in to analyse client requests and open your saved briefs.'}
          </p>

          <form onSubmit={submit} className="mt-8 space-y-4">
            {signup && (
              <label className="block text-sm">
                <span className="mb-1.5 block font-medium">Your name</span>
                <input
                  type="text"
                  required
                  autoComplete="name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="input"
                />
              </label>
            )}

            <label className="block text-sm">
              <span className="mb-1.5 block font-medium">Email</span>
              <input
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="input"
              />
            </label>

            <label className="block text-sm">
              <span className="mb-1.5 block font-medium">Password</span>
              <input
                type="password"
                required
                minLength={signup ? MIN_PASSWORD : undefined}
                autoComplete={signup ? 'new-password' : 'current-password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="input"
              />
              {signup && <span className="mt-1 block text-xs text-neutral-500">At least {MIN_PASSWORD} characters.</span>}
            </label>

            {signup && (
              <label className="block text-sm">
                <span className="mb-1.5 block font-medium">Confirm password</span>
                <input
                  type="password"
                  required
                  autoComplete="new-password"
                  value={confirm}
                  onChange={(e) => setConfirm(e.target.value)}
                  className="input"
                />
              </label>
            )}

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

            <Button type="submit" variant="primary" block disabled={busy}>
              {busy ? 'Please wait…' : signup ? 'Create account' : 'Log in'}
            </Button>

            {!signup && (
              <Button variant="link" size="sm" block onClick={sendResetLink} disabled={busy}>
                Forgot your password?
              </Button>
            )}
          </form>

          <p className="mt-8 text-center text-sm text-neutral-500">
            {signup ? 'Already have an account?' : "Don't have an account?"}{' '}
            <Button variant="link-strong" onClick={() => switchMode(signup ? 'login' : 'signup')}>
              {signup ? 'Log in' : 'Sign up'}
            </Button>
          </p>
        </div>
      </main>
    </div>
  )
}
