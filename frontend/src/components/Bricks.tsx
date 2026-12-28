import type { CSSProperties } from 'react'

/** Top, left and right faces: one colour under a light from the upper left. */
const TONES = {
  green: ['#3fd08a', '#17a562', '#0c7a46'],
  yellow: ['#ffdd70', '#ffc52e', '#d99a00'],
  grey: ['#d5dae6', '#aab2c5', '#7f889e'],
  red: ['#ff7f7a', '#e5383b', '#ab1f27'],
  blue: ['#7fb0ff', '#3b7bf6', '#1f52c4'],
} as const
export type BrickTone = keyof typeof TONES

/** One studded brick, drawn at an angle. Decoration only, so it is never announced. */
export function Brick({ tone, size = 48, symbol, className, style }: { tone: BrickTone; size?: number; symbol?: string; className?: string; style?: CSSProperties }) {
  const [top, left, right] = TONES[tone]
  return (
    <svg aria-hidden="true" width={size} height={size * 1.125} viewBox="0 0 64 72" className={className} style={style}>
      <g stroke="#1c2030" strokeWidth="2.5" strokeLinejoin="round">
        <path d="M4 22 32 36V68L4 54Z" fill={left} />
        <path d="M60 22 32 36V68L60 54Z" fill={right} />
        <path d="M32 8 60 22 32 36 4 22Z" fill={top} />
        <path d="M21 14v7a11 5.5 0 0 0 22 0v-7" fill={left} />
        <ellipse cx="32" cy="14" rx="11" ry="5.5" fill={top} />
      </g>
      {symbol && (
        <text transform="matrix(1 .5 0 1 18 46)" textAnchor="middle" dominantBaseline="central" fontSize="22" fontWeight="700" fontFamily="var(--font-display)" fill="#1c2030">
          {symbol}
        </text>
      )}
    </svg>
  )
}

const LOOSE: { tone: BrickTone; size: number; place: CSSProperties }[] = [
  { tone: 'blue', size: 54, place: { top: '15%', right: '9%' } },
  { tone: 'red', size: 38, place: { top: '26%', right: '26%', animationDelay: '-3s' } },
  { tone: 'yellow', size: 44, place: { bottom: '8%', left: '46%', animationDelay: '-5s' } },
]

/** A few bricks drifting in the background. */
export function LooseBricks() {
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
      {LOOSE.map((b) => (
        <Brick key={b.tone} tone={b.tone} size={b.size} className="brick-float absolute" style={b.place} />
      ))}
    </div>
  )
}

const PIECES: BrickTone[] = ['green', 'yellow', 'red', 'blue', 'green', 'yellow', 'red', 'blue', 'green', 'yellow', 'red', 'blue']

/** Thrown once, from the middle of the card it is in. */
export function BrickBurst() {
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0">
      {PIECES.map((tone, i) => {
        const angle = (i / PIECES.length) * Math.PI * 2
        const style = { '--dx': `${Math.round(Math.cos(angle) * 420)}px`, '--dy': `${Math.round(Math.sin(angle) * 90)}px`, '--turn': `${i % 2 ? 300 : -300}deg` } as CSSProperties
        return <Brick key={i} tone={tone} size={20} className="brick-burst absolute top-1/2 left-1/2" style={style} />
      })}
    </div>
  )
}
