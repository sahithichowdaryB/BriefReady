import { useSyncExternalStore } from 'react'

/** The features the demo's "Things to try" list offers. */
export type Feature = 'analyse' | 'quote' | 'refine' | 'ask' | 'link' | 'reply' | 'scope' | 'pdf' | 'voice' | 'saved' | 'templates'

const KEY = 'briefready.tried'
const listeners = new Set<() => void>()

/** Kept for this browser tab only, so a reload does not clear the ticks. */
const read = () => sessionStorage.getItem(KEY) ?? ''

/** Tick a feature off. Called where the feature is really used, not where its link is pressed. */
export function tried(feature: Feature): void {
  const done = read().split(' ').filter(Boolean)
  if (done.includes(feature)) return
  sessionStorage.setItem(KEY, [...done, feature].join(' '))
  listeners.forEach((tell) => tell())
}

/** A new visitor starts with an empty list. */
export function forgetTried(): void {
  sessionStorage.removeItem(KEY)
  listeners.forEach((tell) => tell())
}

const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => void listeners.delete(listener)
}

export function useTried(): Set<string> {
  return new Set(useSyncExternalStore(subscribe, read).split(' ').filter(Boolean))
}
