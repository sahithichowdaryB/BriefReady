import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react'
import { Icon } from '../components/Icon'

export interface DropdownOption<T extends string> {
  value: T
  label: string
  /** A smaller line under the label. */
  description?: string
}

interface Props<T extends string> {
  /** What is being chosen, in words ("Status"). Read out by screen readers; show it as text next to the dropdown if people need to see it. */
  label: string
  value: T
  options: DropdownOption<T>[]
  onChange: (value: T) => void
  /** Shown when `value` is not one of the options. */
  placeholder?: string
  disabled?: boolean
  /** Smaller, for use inside a toolbar. */
  size?: 'md' | 'sm'
  /** Spacing and placement only. */
  className?: string
}

const ROOM_NEEDED = 280

/**
 * A dropdown that looks the same everywhere and works with the keyboard: open with Enter, Space or the
 * arrow keys, move with the arrows (or Home / End, or by typing the first letters), choose with Enter,
 * close with Escape or by clicking elsewhere. It opens upwards when there is no room below.
 */
export function Dropdown<T extends string>({ label, value, options, onChange, placeholder = 'Choose', disabled, size = 'md', className }: Props<T>) {
  const id = useId()
  const root = useRef<HTMLDivElement>(null)
  const list = useRef<HTMLUListElement>(null)
  const typed = useRef({ text: '', at: 0 })
  const [open, setOpen] = useState(false)
  const [up, setUp] = useState(false)
  const [active, setActive] = useState(0)

  const selected = options.findIndex((o) => o.value === value)
  const current = selected >= 0 ? options[selected] : null

  useEffect(() => {
    if (!open) return
    const onPointer = (e: MouseEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false)
    }
    // Escape closes the list wherever the focus has gone.
    const onKey = (e: globalThis.KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    document.addEventListener('mousedown', onPointer)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onPointer)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  // Keep the highlighted option in view when moving through a long list.
  useEffect(() => {
    if (open) list.current?.children[active]?.scrollIntoView({ block: 'nearest' })
  }, [open, active])

  const show = (at: number) => {
    const box = root.current?.getBoundingClientRect()
    setUp(!!box && window.innerHeight - box.bottom < ROOM_NEEDED && box.top > window.innerHeight - box.bottom)
    setActive(Math.max(0, Math.min(options.length - 1, at)))
    setOpen(true)
  }

  const choose = (index: number) => {
    const option = options[index]
    setOpen(false)
    if (option && option.value !== value) onChange(option.value)
  }

  const onKeyDown = (e: KeyboardEvent<HTMLButtonElement>) => {
    if (disabled || options.length === 0) return
    const move = (to: number) => {
      e.preventDefault()
      if (open) setActive(Math.max(0, Math.min(options.length - 1, to)))
      else show(selected >= 0 ? selected : 0)
    }
    switch (e.key) {
      case 'ArrowDown': return move(open ? active + 1 : selected)
      case 'ArrowUp': return move(open ? active - 1 : selected)
      case 'Home': return move(0)
      case 'End': return move(options.length - 1)
      case 'Escape':
        if (open) {
          e.preventDefault()
          e.stopPropagation()
          setOpen(false)
        }
        return
      case 'Enter':
      case ' ':
        e.preventDefault()
        return open ? choose(active) : show(selected >= 0 ? selected : 0)
      case 'Tab':
        return setOpen(false)
    }
    // Typing the first letters of an option jumps to it.
    if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
      const now = Date.now()
      typed.current = { text: (now - typed.current.at > 700 ? '' : typed.current.text) + e.key.toLowerCase(), at: now }
      const hit = options.findIndex((o) => o.label.toLowerCase().startsWith(typed.current.text))
      if (hit >= 0) {
        if (open) setActive(hit)
        else show(hit)
      }
    }
  }

  const small = size === 'sm'
  return (
    <div ref={root} className={['relative inline-block', className].filter(Boolean).join(' ')}>
      <button
        type="button"
        role="combobox"
        aria-label={label}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={`${id}-list`}
        aria-activedescendant={open ? `${id}-${active}` : undefined}
        disabled={disabled}
        onClick={() => (open ? setOpen(false) : show(selected >= 0 ? selected : 0))}
        onKeyDown={onKeyDown}
        className={`flex w-full items-center justify-between gap-3 rounded-xl border bg-white text-left shadow-sm transition-all duration-200 hover:border-accent/50 disabled:cursor-not-allowed disabled:opacity-40 ${
          open ? 'border-accent shadow-[0_0_0_4px_rgb(109_94_252/0.14)]' : 'border-neutral-300'
        } ${small ? 'px-2.5 py-1.5 text-xs' : 'px-3 py-2 text-sm'}`}
      >
        <span className={`truncate ${current ? '' : 'text-neutral-400'}`}>{current ? current.label : placeholder}</span>
        <Icon name="chevron" className={`size-4 shrink-0 text-neutral-500 transition-transform duration-200 ${open ? 'rotate-180 text-accent' : ''}`} />
      </button>

      {open && (
        <ul
          ref={list}
          id={`${id}-list`}
          role="listbox"
          aria-label={label}
          className={`dropdown-pop absolute left-0 z-40 max-h-64 w-max min-w-full max-w-xs overflow-auto rounded-xl border border-neutral-200/80 bg-white p-1 shadow-lift ${
            up ? 'bottom-full mb-1 origin-bottom' : 'top-full mt-1 origin-top'
          }`}
        >
          {options.map((option, i) => (
            <li
              key={option.value}
              id={`${id}-${i}`}
              role="option"
              aria-selected={i === selected}
              // mousedown, so the dropdown's own button never loses focus before the choice is made.
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => choose(i)}
              onMouseEnter={() => setActive(i)}
              className={`flex cursor-pointer items-center justify-between gap-4 rounded-lg px-3 py-2 ${small ? 'text-xs' : 'text-sm'} ${
                i === active ? 'bg-accent-soft text-accent-deep' : ''
              }`}
            >
              <span className="min-w-0">
                <span className={`block ${i === selected ? 'font-semibold' : ''}`}>{option.label}</span>
                {option.description && <span className="block text-xs text-neutral-500">{option.description}</span>}
              </span>
              {i === selected && <Icon name="check" className="size-4 shrink-0 text-accent" />}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
