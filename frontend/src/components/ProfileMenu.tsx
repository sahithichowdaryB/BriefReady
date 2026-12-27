import type { Session, User } from '@supabase/supabase-js'
import { useEffect, useRef, useState } from 'react'
import { MenuItem, PillButton } from '../widgets'
import { busyWhile } from '../lib/busy'
import { deleteMyData } from '../lib/briefs'
import { supabase } from '../lib/supabase'
import { Icon } from './Icon'

function displayName(user: User): string {
  const given = user.user_metadata?.full_name
  if (typeof given === 'string' && given.trim()) return given.trim()
  const local = (user.email ?? 'Account').split('@')[0]
  return local.replace(/[._-]+/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())
}

function initials(name: string): string {
  const words = name.split(/\s+/).filter(Boolean)
  return (words.length > 1 ? words[0][0] + words[words.length - 1][0] : name.slice(0, 2)).toUpperCase()
}

interface Props {
  session: Session
  /** Open the product tour again. */
  onTour: () => void
}

/** The signed-in user, top right: who they are, change password, log out and delete-my-data. */
export function ProfileMenu({ session, onTour }: Props) {
  const [open, setOpen] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const root = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const onPointer = (e: MouseEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false)
    }
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    document.addEventListener('mousedown', onPointer)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onPointer)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  const user = session.user
  const demo = user.is_anonymous === true
  const name = demo ? 'Demo visitor' : displayName(user)
  const address = demo ? 'Private demo workspace' : user.email
  const since = new Date(user.created_at).toLocaleDateString(undefined, { month: 'long', year: 'numeric' })

  const leave = () => {
    // Signing out of a demo session cannot be undone: there is no password to come back with.
    if (demo && !window.confirm('Leave the demo? You will not be able to get back to this workspace and its briefs.')) return
    void supabase?.auth.signOut()
  }

  const deleteAll = async () => {
    const ok = window.confirm(
      demo
        ? 'Delete this demo workspace and every brief in it? This cannot be undone.'
        : 'Delete your account and every saved brief? This cannot be undone.\n\nBriefs you have not saved are not affected.',
    )
    if (!ok) return
    try {
      await busyWhile('Deleting your data…', deleteMyData) // signs out, which brings back the login page
    } catch (err) {
      console.error('Delete my data failed:', err)
      setMessage('Your data could not be deleted just now. Please try again.')
    }
  }

  return (
    <div ref={root} className="relative">
      <PillButton onClick={() => setOpen((o) => !o)} aria-haspopup="menu" aria-expanded={open} data-tour="profile">
        <span className="relative flex size-9 items-center justify-center rounded-full bg-gradient-to-br from-accent to-aqua text-xs font-semibold text-white shadow-[0_4px_12px_-4px_rgb(109_94_252/0.8)] ring-2 ring-white">
          {initials(name)}
          <span aria-hidden="true" className="absolute -right-0.5 -bottom-0.5 size-2.5 rounded-full border-2 border-white bg-emerald-500" />
        </span>
        <span className="hidden text-left leading-tight sm:block">
          <span className="block max-w-40 truncate text-sm font-medium">{name}</span>
          <span className="block max-w-40 truncate text-xs text-neutral-500">{address}</span>
        </span>
        <Icon name="chevron" className={`size-4 text-neutral-500 transition-transform duration-200 ${open ? 'rotate-180 text-accent' : ''}`} />
      </PillButton>

      {open && (
        <div
          role="menu"
          aria-label="Account"
          className="dropdown-pop absolute right-0 z-30 mt-2 w-72 origin-top-right overflow-hidden rounded-2xl border border-neutral-200/80 bg-white shadow-lift"
        >
          <div className="relative flex items-center gap-3 overflow-hidden bg-neutral-950 p-4 text-white">
            <div aria-hidden="true" className="pointer-events-none absolute inset-0">
              <div className="aurora absolute -top-16 -left-10 size-40 rounded-full bg-accent/45 blur-2xl" />
              <div className="aurora absolute -right-10 -bottom-16 size-40 rounded-full bg-aqua/25 blur-2xl [animation-delay:-6s]" />
            </div>
            <span className="relative flex size-12 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-accent to-aqua text-sm font-semibold text-white shadow-[0_6px_18px_-6px_rgb(109_94_252/0.9)] ring-2 ring-white/25">
              {initials(name)}
            </span>
            <span className="relative min-w-0 leading-tight">
              <span className="block truncate font-semibold">{name}</span>
              <span className="block truncate text-xs text-neutral-400">{address}</span>
              {!demo && <span className="mt-1 block text-xs text-neutral-400">Member since {since}</span>}
            </span>
          </div>

          <div className="p-1.5 text-sm">
            <MenuItem
              icon="sparkle"
              onClick={() => {
                setOpen(false)
                onTour()
              }}
            >
              Take the tour
            </MenuItem>
            {!demo && (
              <MenuItem icon="key" onClick={() => window.location.assign('/reset-password')}>
                Change password
              </MenuItem>
            )}
            <MenuItem icon="logout" onClick={leave}>
              {demo ? 'Leave demo' : 'Log out'}
            </MenuItem>
            <div className="my-1.5 border-t border-neutral-200" />
            <MenuItem icon="trash" quiet onClick={deleteAll}>
              Delete my data
            </MenuItem>
            {message && (
              <p role="alert" className="mx-3 my-2 border-l-2 border-ink pl-2 text-xs">
                {message}
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
