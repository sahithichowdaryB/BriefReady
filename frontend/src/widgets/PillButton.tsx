import type { ButtonHTMLAttributes, ReactNode } from 'react'

interface Props extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'className' | 'children'> {
  children: ReactNode
}

/** A rounded, outlined button that holds a small picture and some text (the signed-in user, top right). */
export function PillButton({ children, type = 'button', ...rest }: Props) {
  return (
    <button
      type={type}
      {...rest}
      className="flex items-center gap-3 rounded-xl border-2 border-ink bg-white py-0.5 pr-3 pl-1 shadow-[0_3px_0_var(--color-ink)] transition-all duration-200 hover:bg-accent-soft active:translate-y-0.5 active:shadow-none"
    >
      {children}
    </button>
  )
}
