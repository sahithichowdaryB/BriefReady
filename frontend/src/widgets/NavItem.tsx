import type { ButtonHTMLAttributes } from 'react'
import { Icon, type IconName } from '../components/Icon'

interface Props extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'className' | 'children'> {
  icon: IconName
  label: string
  /** The page being shown. */
  active: boolean
}

/** One entry of the menu on the left. */
export function NavItem({ icon, label, active, type = 'button', ...rest }: Props) {
  return (
    <button
      type={type}
      aria-current={active ? 'page' : undefined}
      {...rest}
      className={`group relative flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-all duration-200 ${
        active
          ? 'bg-gradient-to-r from-white/[0.14] to-white/[0.02] text-white shadow-[inset_0_0_0_1px_rgb(255_255_255/0.08)]'
          : 'text-neutral-400 hover:translate-x-0.5 hover:bg-white/[0.06] hover:text-white'
      }`}
    >
      {active && (
        <span className="absolute inset-y-2 left-0 w-1 rounded-full bg-gradient-to-b from-accent to-aqua shadow-[0_0_12px_rgb(109_94_252/0.9)]" />
      )}
      <Icon name={icon} className={`size-5 transition-colors ${active ? 'text-aqua' : 'group-hover:text-aqua'}`} />
      {label}
    </button>
  )
}
