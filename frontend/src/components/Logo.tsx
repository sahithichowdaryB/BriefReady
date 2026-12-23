interface MarkProps {
  /** "dark" is a black tile for light backgrounds, "light" a white tile for dark ones. */
  tone?: 'dark' | 'light'
  size?: number
}

/** The BriefReady mark: a page with a check, on a rounded tile. */
export function LogoMark({ tone = 'dark', size = 32 }: MarkProps) {
  const tile = tone === 'dark' ? '#0a0a0a' : '#ffffff'
  const page = tone === 'dark' ? '#ffffff' : '#0a0a0a'

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      role="img"
      aria-label="BriefReady"
      style={tone === 'light' ? { filter: 'drop-shadow(0 0 10px rgb(109 94 252 / 0.65))' } : undefined}
    >
      <rect width="32" height="32" rx="8" fill={tile} />
      <path d="M9.5 6H18l6 6v12.5a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 8 24.5v-17A1.5 1.5 0 0 1 9.5 6Z" fill={page} />
      <path d="M18 6v4.5a1.5 1.5 0 0 0 1.5 1.5H24" stroke={tile} strokeOpacity=".35" strokeWidth="1.2" />
      <path d="m12.2 18.4 2.7 2.7 5.1-5.6" stroke={tile} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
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
      <span className="text-lg font-semibold tracking-tight">
        Brief<span className="font-normal opacity-70">Ready</span>
      </span>
    </span>
  )
}
