import { useState } from 'react'
import { Button } from '../widgets'
import { useBusy } from '../lib/useBusy'
import { supabase } from '../lib/supabase'
import { Logo } from './Logo'

const MIN_PASSWORD = 8

function explain(error: { code?: string; message: string }): string {
  switch (error.code) {
    case 'same_password':
      return 'Choose a password you have not used before.'
    case 'weak_password':
      return `Choose a stronger password (at least ${MIN_PASSWORD} characters).`
    case 'session_not_found':
    case 'not_authenticated':
      return 'This link has expired. Go back to the login page and ask for a new one.'
    default:
      console.error('Password change failed:', error.code, error.message)
      return 'Your password could not be saved. Please try again.'
  }
}

interface Props {
  /** True when arriving from an emailed reset link, false when a signed-in user chose "Change password". */
  fromEmailLink: boolean
  onDone: () => void
}

/** Choose a new password. Reached from the emailed reset link, or from the profile menu. */
export function ResetPasswordPage({ fromEmailLink, onDone }: Props) {
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [busy, setBusy] = useState(false)
  useBusy(busy, 'Saving your new password…')
  const [error, setError] = useState<string | null>(null)
  const [updated, setUpdated] = useState(false)

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!supabase) return
    setError(null)
    if (password.length < MIN_PASSWORD) return setError(`Use at least ${MIN_PASSWORD} characters for your password.`)
    if (password !== confirm) return setError('The two passwords do not match.')

    setBusy(true)
    const { error: failure } = await supabase.auth.updateUser({ password })
    setBusy(false)
    if (failure) return setError(explain(failure))
    setUpdated(true)
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-white px-6 py-12">
      <div className="w-full max-w-sm">
        <Logo size={34} className="mb-10" />

        {updated ? (
          <>
            <h1 className="text-3xl font-semibold tracking-tight">Password updated</h1>
            <p className="mt-2 text-sm text-neutral-500">
              Your new password is saved. Use it the next time you log in.
            </p>
            <Button variant="primary" block className="mt-8" onClick={onDone}>
              Continue to BriefReady
            </Button>
          </>
        ) : (
          <>
            <h1 className="text-3xl font-semibold tracking-tight">Choose a new password</h1>
            <p className="mt-2 text-sm text-neutral-500">
              {fromEmailLink
                ? 'You are signed in with your reset link. Pick a new password to finish.'
                : 'Pick a new password for your account.'}
            </p>

            <form onSubmit={submit} className="mt-8 space-y-4">
              <label className="block text-sm">
                <span className="mb-1.5 block font-medium">New password</span>
                <input
                  type="password"
                  required
                  minLength={MIN_PASSWORD}
                  autoComplete="new-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="input"
                />
                <span className="mt-1 block text-xs text-neutral-500">At least {MIN_PASSWORD} characters.</span>
              </label>
              <label className="block text-sm">
                <span className="mb-1.5 block font-medium">Confirm new password</span>
                <input
                  type="password"
                  required
                  autoComplete="new-password"
                  value={confirm}
                  onChange={(e) => setConfirm(e.target.value)}
                  className="input"
                />
              </label>

              {error && (
                <p role="alert" className="border-l-2 border-ink bg-neutral-100 px-3 py-2 text-sm">
                  {error}
                </p>
              )}

              <Button type="submit" variant="primary" block disabled={busy}>
                {busy ? 'Please wait…' : 'Save new password'}
              </Button>
              {!fromEmailLink && (
                <Button variant="link" size="sm" block onClick={onDone}>
                  Cancel
                </Button>
              )}
            </form>
          </>
        )}
      </div>
    </div>
  )
}
