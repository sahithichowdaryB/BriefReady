import { useEffect, useState } from 'react'
import { shuffle } from '../lib/funFacts'
import { fetchFunFacts } from '../lib/funFactsStore'

const SECONDS_PER_FACT = 7

/** A freelancer fact that changes every few seconds, fading in, with a thin bar counting down to the next. */
export function LoadingFacts() {
  const [facts, setFacts] = useState<string[]>([])
  const [index, setIndex] = useState(0)

  useEffect(() => {
    let current = true
    fetchFunFacts().then((all) => current && setFacts(shuffle(all)))
    return () => {
      current = false
    }
  }, [])

  useEffect(() => {
    if (facts.length < 2) return
    const timer = setInterval(() => setIndex((i) => (i + 1) % facts.length), SECONDS_PER_FACT * 1000)
    return () => clearInterval(timer)
  }, [facts])

  if (facts.length === 0) return null
  const shown = index % facts.length
  return (
    <aside aria-label="Fun fact" className="mt-12 flex w-full max-w-lg flex-col items-center text-center">
      <p className="eyebrow">Did you know?</p>
      {/* The key makes a new fact fade in instead of just swapping. */}
      <p
        key={shown}
        className="fact-in mt-3 min-h-[4.5rem] text-lg leading-relaxed text-neutral-800"
        style={{ animation: 'fact-in 0.6s ease-out both' }}
      >
        {facts[shown]}
      </p>
      {facts.length > 1 && (
        <span className="mt-4 block h-0.5 w-24 overflow-hidden rounded-full bg-neutral-200" aria-hidden="true">
          <span
            key={shown}
            className="fact-timer block h-full origin-left rounded-full bg-gradient-to-r from-accent to-aqua"
            style={{ animation: `fact-timer ${SECONDS_PER_FACT}s linear both` }}
          />
        </span>
      )}
    </aside>
  )
}
