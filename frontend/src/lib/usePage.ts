import { useCallback, useEffect, useState } from 'react'
import type { Page } from '../components/Sidebar'

/** One address per page, and one per saved brief, so a refresh, a bookmark and the back button land where you were. */
export const PATHS: Record<Page, string> = {
  brief: '/',
  saved: '/saved',
  templates: '/templates',
  support: '/support',
}

const BRIEF_PATH = /^\/brief\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i

export interface Route {
  page: Page
  /** Set on /brief/<id>: the saved brief to show. */
  briefId: string | null
}

export function pathFor(page: Page, briefId: string | null = null): string {
  return page === 'brief' && briefId ? `/brief/${briefId}` : PATHS[page]
}

function parse(pathname: string): Route | null {
  const clean = pathname.replace(/\/+$/, '') || '/'
  const brief = BRIEF_PATH.exec(clean)
  if (brief) return { page: 'brief', briefId: brief[1].toLowerCase() }
  const page = (Object.keys(PATHS) as Page[]).find((p) => PATHS[p] === clean)
  return page ? { page, briefId: null } : null
}

const HOME: Route = { page: 'brief', briefId: null }

/** The current page (and saved brief, if any), kept in step with the address bar. */
export function useRoute() {
  const [route, setRoute] = useState<Route>(() => parse(window.location.pathname) ?? HOME)

  useEffect(() => {
    // An address that is not a page (for example /nonsense) becomes the home page.
    if (parse(window.location.pathname) === null) window.history.replaceState(null, '', PATHS.brief)

    const onBackOrForward = () => setRoute(parse(window.location.pathname) ?? HOME)
    window.addEventListener('popstate', onBackOrForward)
    return () => window.removeEventListener('popstate', onBackOrForward)
  }, [])

  /** Go to a page. `replace` swaps the current history entry instead of adding one. */
  const navigate = useCallback((page: Page, briefId: string | null = null, replace = false) => {
    const path = pathFor(page, briefId)
    if (window.location.pathname !== path) {
      if (replace) window.history.replaceState(null, '', path)
      else window.history.pushState(null, '', path)
    }
    setRoute({ page, briefId: page === 'brief' ? briefId : null })
  }, [])

  return { ...route, navigate }
}
