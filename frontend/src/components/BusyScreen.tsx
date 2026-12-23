import { useEffect, useState, useSyncExternalStore } from 'react'
import { getBusy, subscribeBusy } from '../lib/busy'
import { LoadingFacts } from './LoadingFacts'

/** Short waits finish before this, so a quick save never flashes a whole screen. */
const SHOW_AFTER_MS = 300

/**
 * `page`: only the area where the page shows, so the menu (and the top bar) stay usable.
 * `window`: the whole window, for the screens that have no menu (login, new password).
 */
export type Area = 'page' | 'window'

const PLACE: Record<Area, string> = {
  // Below the 4rem top bar, and to the right of the 16rem menu once the menu is always shown (lg).
  page: 'fixed top-16 right-0 bottom-0 left-0 z-[25] lg:left-64',
  window: 'fixed inset-0 z-50',
}

/** Rings spreading out from a beating centre, with a dot circling them. Pure CSS, so it never stalls. */
function Loader() {
  return (
    <div className="relative size-28" aria-hidden="true">
      {[0, 0.8, 1.6].map((delay) => (
        <span
          key={delay}
          className="loader-ring absolute inset-0 rounded-full border-2 border-accent"
          style={{ animation: `loader-ring 2.4s cubic-bezier(0.2, 0.6, 0.3, 1) ${delay}s infinite` }}
        />
      ))}
      <span className="loader-orbit absolute inset-2" style={{ animation: 'loader-orbit 1.6s linear infinite' }}>
        <span className="absolute top-0 left-1/2 size-3 -translate-x-1/2 rounded-full bg-aqua shadow-[0_0_14px_rgb(34_211_238/0.9)]" />
      </span>
      <span className="absolute inset-0 flex items-center justify-center">
        <span className="loader-core size-6 rounded-full bg-gradient-to-br from-accent to-aqua shadow-[0_0_24px_rgb(109_94_252/0.55)]" style={{ animation: 'loader-core 1.2s ease-in-out infinite' }} />
      </span>
    </div>
  )
}

function Screen({ label, area, instant }: { label: string; area: Area; instant: boolean }) {
  // Starts hidden every time something begins waiting (unless it must show at once), because this only exists while something is.
  const [late, setLate] = useState(false)
  useEffect(() => {
    const timer = setTimeout(() => setLate(true), SHOW_AFTER_MS)
    return () => clearTimeout(timer)
  }, [])

  if (!instant && !late) return null
  return (
    <div className={`${PLACE[area]} flex flex-col items-center justify-center bg-white px-6`} aria-busy="true">
      <Loader />
      {/* Not shown, but read out to anyone using a screen reader. */}
      <p role="status" aria-live="polite" className="sr-only">
        {label}
      </p>
      <LoadingFacts />
    </div>
  )
}

/** The one loading screen for every action that has to wait, with a fun fact to read. */
export function BusyScreen({ area }: { area: Area }) {
  const busy = useSyncExternalStore(subscribeBusy, getBusy)
  return busy === null ? null : <Screen label={busy.label} area={area} instant={busy.instant} />
}
