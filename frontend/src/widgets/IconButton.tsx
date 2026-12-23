import type { ButtonHTMLAttributes } from 'react'
import { Icon, type IconName } from '../components/Icon'

/**
 *   plain      an icon on its own in a list row (move up, remove)
 *   outlined   an icon with a border (open the menu on a small screen)
 *   on-dark    an icon on the dark menu
 */
export type IconButtonLook = 'plain' | 'outlined' | 'on-dark'

const LOOK: Record<IconButtonLook, string> = {
  plain: 'p-2 text-neutral-500 hover:bg-accent-soft hover:text-accent-deep disabled:opacity-30',
  outlined: 'border border-neutral-200 bg-white p-2 shadow-sm hover:border-accent/50 hover:bg-accent-soft',
  'on-dark': 'p-1.5 text-neutral-400 hover:bg-white/10 hover:text-white',
}

interface Props extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'className' | 'children' | 'aria-label'> {
  icon: IconName
  /** What the button does, in words: it is the only thing a screen reader announces. */
  label: string
  look?: IconButtonLook
  /** The icon at full size (menu button) instead of the small one used in lists. */
  large?: boolean
  /** Turn the icon upside down (a "chevron down" becomes "up"). */
  flip?: boolean
  /** Spacing and placement only. */
  className?: string
}

export function IconButton({ icon, label, look = 'plain', large, flip, className, type = 'button', ...rest }: Props) {
  const size = large ? 'size-5' : 'size-4'
  return (
    <button
      type={type}
      aria-label={label}
      {...rest}
      className={['rounded-lg transition-all duration-200 active:scale-90', LOOK[look], className].filter(Boolean).join(' ')}
    >
      <Icon name={icon} className={`${size} ${flip ? 'rotate-180' : ''}`} />
    </button>
  )
}
