/**
 * Which actions are waiting right now. Anything that takes a while (analysing, saving, deleting,
 * logging in...) registers here, and one full-page screen shows while at least one is waiting.
 */
interface Job {
  label: string
  instant: boolean
}

export interface Busy {
  label: string
  /** Show the screen at once, instead of only if the wait turns out to be long. */
  instant: boolean
}

let jobs: Job[] = []
let snapshot: Busy | null = null
const listeners = new Set<() => void>()

function publish() {
  snapshot = jobs.length === 0 ? null : { label: jobs[jobs.length - 1].label, instant: jobs.some((j) => j.instant) }
  listeners.forEach((l) => l())
}

/**
 * Start waiting. Returns the function that stops it; calling that more than once does no harm.
 *
 * Quick things (a save, a delete) leave `instant` off: the screen only appears if they turn out to be
 * slow, so they never flash it. Loading a page, or anything that always takes a while, sets it, so the
 * screen is there from the first moment instead of arriving after the page has already shown.
 */
export function beginBusy(label: string, instant = false): () => void {
  const job: Job = { label, instant }
  jobs = [...jobs, job]
  publish()
  return () => {
    if (!jobs.includes(job)) return
    jobs = jobs.filter((j) => j !== job)
    publish()
  }
}

/** Wait while a promise runs, whatever way it ends. */
export async function busyWhile<T>(label: string, work: () => Promise<T>): Promise<T> {
  const end = beginBusy(label)
  try {
    return await work()
  } finally {
    end()
  }
}

/** What is waiting right now (the most recent label), or null when nothing is. The same object until something changes. */
export const getBusy = () => snapshot

/** The label of the most recent action still waiting, or null when nothing is. */
export const getBusyLabel = () => snapshot?.label ?? null

export function subscribeBusy(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}
