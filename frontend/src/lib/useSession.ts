import type { Session } from '@supabase/supabase-js'
import { useCallback, useEffect, useState } from 'react'
import { supabase } from './supabase'

interface SessionState {
  session: Session | null
  /** False until we know whether someone is signed in, so a returning user never sees the login page flash up. */
  ready: boolean
  /** True after someone opened a password-reset link: they must choose a new password before anything else. */
  recovering: boolean
}

/** The signed-in session, if any. Also picks up the sign-in when an emailed link is opened. */
export function useSession() {
  const [state, setState] = useState<SessionState>({ session: null, ready: !supabase, recovering: false })

  useEffect(() => {
    if (!supabase) return
    supabase.auth
      .getSession()
      .then(({ data }) => setState((s) => ({ ...s, session: data.session, ready: true })))
      .catch((e) => {
        console.warn('Could not read the session', e)
        setState((s) => ({ ...s, ready: true })) // show the front page rather than a spinner forever
      })
    const { data } = supabase.auth.onAuthStateChange((event, session) =>
      setState((s) => ({
        session,
        ready: true,
        recovering: event === 'PASSWORD_RECOVERY' || (s.recovering && event !== 'SIGNED_OUT'),
      })),
    )
    return () => data.subscription.unsubscribe()
  }, [])

  const finishRecovery = useCallback(() => setState((s) => ({ ...s, recovering: false })), [])

  return { ...state, finishRecovery }
}
