import type { ButtonHTMLAttributes, ReactNode } from 'react'

interface Props extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'className' | 'children'> {
  /** The row that is currently open or highlighted. */
  selected?: boolean
  children: ReactNode
}

/** A whole row of a list that can be clicked (an item of the brief). */
export function RowButton({ selected, children, type = 'button', ...rest }: Props) {
  return (
    <button
      type={type}
      {...rest}
      className={`flex min-w-0 flex-1 items-start gap-3 rounded-xl px-2 py-3 text-left text-sm transition-all duration-200 ${
        selected ? 'bg-accent-soft ring-1 ring-accent/30' : 'hover:bg-accent-soft/50'
      }`}
    >
      {children}
    </button>
  )
}
