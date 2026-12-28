import type { AnchorHTMLAttributes, ButtonHTMLAttributes, ReactNode } from 'react'
import { Icon, type IconName } from '../components/Icon'

/**
 * The one button of the app. Every clickable action uses this (or one of its siblings in this folder),
 * so a change to how buttons look is made here and nowhere else.
 *
 *   primary     the main action of a screen, a green brick
 *   secondary   any other action, white with an outline
 *   ghost       a quiet action inside a list or card (Edit, History, Not a conflict)
 *   link        text that looks like a link, muted (Cancel, Back)
 *   link-strong text that looks like a link, in full black (a switch between two forms)
 */
export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'link' | 'link-strong'
export type ButtonSize = 'md' | 'sm'

const BASE = 'font-display inline-flex items-center justify-center gap-2 transition-all duration-200 ease-out-soft disabled:cursor-not-allowed'
const SHAPE = 'rounded-lg font-semibold tracking-wide'
/** A key that sits proud of the page, rises under the pointer and is pushed flat when pressed. */
const KEY = 'border-2 border-ink shadow-[0_4px_0_var(--color-ink)] not-disabled:hover:-translate-y-0.5 not-disabled:hover:shadow-[0_6px_0_var(--color-ink)] not-disabled:active:translate-y-1 not-disabled:active:shadow-none disabled:opacity-40'

const VARIANT: Record<ButtonVariant, string> = {
  primary: `${SHAPE} ${KEY} sheen bg-play text-white not-disabled:hover:bg-play-deep`,
  secondary: `${SHAPE} ${KEY} bg-white text-ink not-disabled:hover:bg-accent-soft not-disabled:hover:text-accent-deep`,
  ghost: `${SHAPE} text-neutral-500 hover:bg-accent-soft hover:text-accent-deep disabled:opacity-40`,
  link: 'font-medium text-neutral-500 underline decoration-neutral-300 underline-offset-4 hover:text-accent-deep hover:decoration-accent disabled:opacity-40',
  'link-strong': 'font-semibold text-ink underline decoration-neutral-300 underline-offset-4 hover:text-accent-deep hover:decoration-accent disabled:opacity-40',
}

// Links are text, so they only have a text size. The rest also have padding.
const SIZE: Record<'boxed' | 'text', Record<ButtonSize, string>> = {
  boxed: { md: 'px-4 py-2 text-sm', sm: 'px-3 py-1.5 text-xs' },
  text: { md: 'text-sm', sm: 'text-xs' },
}

interface Look {
  variant?: ButtonVariant
  size?: ButtonSize
  /** Fill the width of the space it is in. */
  block?: boolean
  icon?: IconName
  /** Spacing and placement only (for example "mt-5"). The look itself comes from the variant. */
  className?: string
  children: ReactNode
}

function classesFor({ variant = 'secondary', size = 'md', block, className }: Look): string {
  const text = variant === 'link' || variant === 'link-strong'
  const sizing = text ? `${SIZE.text[size]}${block ? ' w-full' : ''}` : block ? `w-full py-2.5 ${size === 'sm' ? 'text-xs' : 'text-sm'}` : SIZE.boxed[size]
  return [BASE, VARIANT[variant], sizing, className].filter(Boolean).join(' ')
}

type ButtonProps = Look & Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'className' | 'children'>
type LinkProps = Look & Omit<AnchorHTMLAttributes<HTMLAnchorElement>, 'className' | 'children'> & { href: string }

/** A button, or, when given an `href`, a link that looks exactly like one. */
export function Button(props: ButtonProps | LinkProps) {
  const { variant, size, block, icon, className, children, ...rest } = props
  const classes = classesFor({ variant, size, block, className, children })
  const content = (
    <>
      {icon && <Icon name={icon} className="size-4" />}
      {children}
    </>
  )
  if ('href' in rest && rest.href !== undefined) {
    return (
      <a {...(rest as AnchorHTMLAttributes<HTMLAnchorElement>)} className={classes}>
        {content}
      </a>
    )
  }
  const { type = 'button', ...buttonProps } = rest as ButtonHTMLAttributes<HTMLButtonElement>
  return (
    <button type={type} {...buttonProps} className={classes}>
      {content}
    </button>
  )
}
