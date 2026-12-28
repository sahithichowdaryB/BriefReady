interface MarkProps {
  /** "dark" is a blue brick for light backgrounds, "light" a white one for dark backgrounds. */
  tone?: 'dark' | 'light'
  size?: number
}

/** The BriefReady mark: a page with a check, on the front of a two-stud brick. */
export function LogoMark({ tone = 'dark', size = 32 }: MarkProps) {
  const tile = tone === 'dark' ? '#2563eb' : '#ffffff'
  const page = tone === 'dark' ? '#ffffff' : '#2563eb'

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      role="img"
      aria-label="BriefReady"
    >
      <path d="M5 0h8v4h6V0h8v4h5v28H0V4h5Z" fill={tile} />
      <g transform="translate(3.2 5.6) scale(.8)">
      <path d="M9.5 6H18l6 6v12.5a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 8 24.5v-17A1.5 1.5 0 0 1 9.5 6Z" fill={page} />
      <path d="M18 6v4.5a1.5 1.5 0 0 0 1.5 1.5H24" stroke={tile} strokeOpacity=".35" strokeWidth="1.2" />
      <path d="m12.2 18.4 2.7 2.7 5.1-5.6" stroke={tile} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      </g>
    </svg>
  )
}

interface LogoProps extends MarkProps {
  className?: string
}

/** Mark and wordmark together. */
export function Logo({ tone = 'dark', size = 32, className = '' }: LogoProps) {
  return (
    <span className={`inline-flex items-center gap-2.5 ${className}`}>
      <LogoMark tone={tone} size={size} />
      <span className="font-display text-xl font-semibold">
        Brief<span className="font-normal opacity-70">Ready</span>
      </span>
    </span>
  )
}
