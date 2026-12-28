import { useCallback, useEffect, useState } from 'react'
import type { ClientLink } from '../types/brief'
import { stateOf } from './clientLink'
import { LinksNotSetUp, listLinks } from './links'

const NONE: ClientLink[] = []

/** The links of the brief on screen. While one is open, looks for the client's answers every half minute and whenever the page is returned to. */
export function useClientLinks(briefId: string | null) {
  const [loaded, setLoaded] = useState<{ briefId: string; links: ClientLink[] } | null>(null)
  const [problem, setProblem] = useState<{ briefId: string; message: string; notSetUp: boolean } | null>(null)

  const reload = useCallback(async () => {
    if (!briefId) return
    try {
      const links = await listLinks(briefId)
      setLoaded({ briefId, links })
      setProblem(null)
    } catch (e) {
      setProblem({ briefId, message: e instanceof Error ? e.message : 'The client link could not be loaded just now.', notSetUp: e instanceof LinksNotSetUp })
    }
  }, [briefId])

  // Nothing of another brief is ever shown, even while this one's links are on their way.
  const mine = loaded && loaded.briefId === briefId ? loaded : null
  const links = mine?.links ?? NONE
  const watching = links.some((l) => stateOf(l) === 'open')

  useEffect(() => {
    // oxlint-disable-next-line react-hooks/set-state-in-effect
    void reload()
  }, [reload])

  useEffect(() => {
    if (!watching) return
    const look = () => {
      if (document.visibilityState === 'visible') void reload()
    }
    const timer = setInterval(look, 30_000)
    window.addEventListener('focus', look)
    document.addEventListener('visibilitychange', look)
    return () => {
      clearInterval(timer)
      window.removeEventListener('focus', look)
      document.removeEventListener('visibilitychange', look)
    }
  }, [watching, reload])

  return { links, ready: mine !== null, problem: problem && problem.briefId === briefId ? problem : null, reload }
}
