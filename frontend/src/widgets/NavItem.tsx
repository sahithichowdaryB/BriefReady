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
          ? 'bg-accent text-white shadow-[0_4px_0_#0f2f80]'
          : 'text-neutral-300 hover:translate-x-1 hover:bg-white/10 hover:text-white'
      }`}
    >
      <Icon name={icon} className={`size-5 transition ${active ? 'text-white' : 'group-hover:-rotate-6 group-hover:scale-110 group-hover:text-aqua'}`} />
      {label}
    </button>
  )
}
