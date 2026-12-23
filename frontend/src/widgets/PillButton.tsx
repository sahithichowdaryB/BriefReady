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
      className="flex items-center gap-3 rounded-full border border-white/70 bg-white/70 py-1 pr-3 pl-1 shadow-[0_1px_2px_rgb(10_10_10/0.06),0_8px_18px_-10px_rgb(60_40_180/0.45)] backdrop-blur-md transition-all duration-200 hover:border-accent/40 hover:shadow-[0_1px_2px_rgb(10_10_10/0.06),0_12px_24px_-10px_rgb(109_94_252/0.6)] aria-expanded:border-accent/50 aria-expanded:bg-white"
    >
      {children}
    </button>
  )
}
