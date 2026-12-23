import type { ButtonHTMLAttributes, ReactNode } from 'react'
import { Icon, type IconName } from '../components/Icon'

interface Props extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'className' | 'children'> {
  icon: IconName
  /** A less prominent entry, such as the one that deletes things. */
  quiet?: boolean
  children: ReactNode
}

/** One row of a pop-up menu (the profile menu). */
export function MenuItem({ icon, quiet, children, type = 'button', ...rest }: Props) {
  return (
    <button
      type={type}
      role="menuitem"
      {...rest}
      className={`flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left transition hover:bg-accent-soft hover:text-accent-deep ${
        quiet ? 'text-neutral-600' : ''
      }`}
    >
      <Icon name={icon} className="size-4" /> {children}
    </button>
  )
}
