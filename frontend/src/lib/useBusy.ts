import { useLayoutEffect } from 'react'
import { beginBusy } from './busy.ts'

/**
 * Show the loading screen for as long as `active` is true. It is registered before the browser paints,
 * so with `instant` the very first frame already has the screen.
 */
export function useBusy(active: boolean, label: string, instant = false) {
  useLayoutEffect(() => {
    if (!active) return
    return beginBusy(label, instant)
  }, [active, label, instant])
}
