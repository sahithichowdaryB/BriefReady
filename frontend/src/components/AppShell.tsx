import type { Session } from '@supabase/supabase-js'
import { useEffect, useState, type ReactNode } from 'react'
import { IconButton } from '../widgets'
import { BusyScreen } from './BusyScreen'
import { ProfileMenu } from './ProfileMenu'
import { Sidebar, type Page } from './Sidebar'

const TITLES: Record<Page, string> = {
  brief: 'New brief',
  saved: 'Saved briefs',
  templates: 'Templates',
  support: 'Support',
}

interface Props {
  page: Page
  session: Session | null
  onNavigate: (page: Page) => void
  /** Open the product tour (from the profile menu). */
  onTour: () => void
  children: ReactNode
}

/** Menu on the left, profile on the right, the page in the middle. */
export function AppShell({ page, session, onNavigate, onTour, children }: Props) {
  const [menuOpen, setMenuOpen] = useState(false)

  useEffect(() => {
    document.title = page === 'brief' ? 'BriefReady' : `${TITLES[page]} · BriefReady`
  }, [page])

  return (
    <div className="min-h-screen">
      <Sidebar
        page={page}
        canSave={!!session}
        open={menuOpen}
        onNavigate={(next) => {
          setMenuOpen(false)
          onNavigate(next)
        }}
        onClose={() => setMenuOpen(false)}
      />

      <div className="lg:pl-64">
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-3 border-b border-neutral-200/70 bg-white/70 px-4 backdrop-blur-xl after:absolute after:inset-x-0 after:-bottom-px after:h-px after:bg-gradient-to-r after:from-transparent after:via-accent/40 after:to-transparent sm:px-8">
          <div className="flex items-center gap-3">
            <IconButton icon="menu" look="outlined" large label="Open menu" className="lg:hidden" onClick={() => setMenuOpen(true)} />
          </div>
          {session && <ProfileMenu session={session} onTour={onTour} />}
        </header>

        <main className="mx-auto max-w-6xl px-4 py-8 sm:px-8">{children}</main>
      </div>

      <BusyScreen area="page" />
    </div>
  )
}
