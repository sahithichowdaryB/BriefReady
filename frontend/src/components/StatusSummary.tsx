import { useEffect, useState } from 'react'
import type { StatusKind } from '../lib/status'

interface Props {
  counts: Record<StatusKind, number> & { total: number }
}

/** A number that counts up to its value, unless the person has asked for less motion. */
function CountUp({ value }: { value: number }) {
  const [shown, setShown] = useState(0)
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      const frame = requestAnimationFrame(() => setShown(value))
      return () => cancelAnimationFrame(frame)
    }
    const start = performance.now()
    let frame = 0
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / 700)
      setShown(Math.round(value * (1 - Math.pow(1 - t, 3))))
      if (t < 1) frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [value])
  return <span className="tabular-nums">{shown}</span>
}

const TILES: { key: 'total' | StatusKind; label: string; look: string; dot: string }[] = [
  { key: 'total', label: 'All briefs', look: 'from-neutral-900 to-neutral-700 text-white', dot: 'bg-white/70' },
  { key: 'new', label: 'Not asked yet', look: 'from-white to-neutral-50 text-ink', dot: 'bg-neutral-400' },
  { key: 'waiting', label: 'Waiting for reply', look: 'from-amber-50 to-white text-amber-900', dot: 'bg-amber-400' },
  { key: 'replied', label: 'Reply received', look: 'from-accent to-accent-deep text-white', dot: 'bg-white' },
  { key: 'settled', label: 'All settled', look: 'from-emerald-50 to-white text-emerald-900', dot: 'bg-emerald-500' },
]

/** Where all the saved briefs stand, at a glance. */
export function StatusSummary({ counts }: Props) {
  return (
    <ul aria-label="Briefs by status" className="stagger mb-6 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
      {TILES.map((tile) => (
        <li
          key={tile.key}
          className={`card relative overflow-hidden bg-gradient-to-br px-4 py-4 ${tile.look}`}
        >
          <p className="text-3xl font-semibold tracking-tight">
            <CountUp value={counts[tile.key]} />
          </p>
          <p className="mt-1 flex items-center gap-2 text-xs font-medium opacity-80">
            <span aria-hidden="true" className={`size-1.5 rounded-full ${tile.dot} ${tile.key === 'replied' && counts.replied > 0 ? 'animate-pulse' : ''}`} />
            {tile.label}
          </p>
        </li>
      ))}
    </ul>
  )
}
