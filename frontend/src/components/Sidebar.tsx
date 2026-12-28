import { IconButton, NavItem } from '../widgets'
import { type IconName } from './Icon'
import { Logo } from './Logo'

export type Page = 'brief' | 'saved' | 'templates' | 'support'

interface Props {
  page: Page
  /** Saved briefs need an account, so the item is hidden when login is not configured. */
  canSave: boolean
  open: boolean
  onNavigate: (page: Page) => void
  onClose: () => void
}

const NAV: { id: Page; label: string; icon: IconName; needsAccount?: boolean }[] = [
  { id: 'brief', label: 'New brief', icon: 'workspace' },
  { id: 'saved', label: 'Saved briefs', icon: 'saved', needsAccount: true },
  { id: 'templates', label: 'Templates', icon: 'templates' },
]

export function Sidebar({ page, canSave, open, onNavigate, onClose }: Props) {
  return (
    <>
      {open && <div className="fixed inset-0 z-30 bg-black/60 lg:hidden" onClick={onClose} aria-hidden="true" />}

      <aside
        aria-label="Main menu"
        className={`on-dark fixed inset-y-0 left-0 z-40 flex w-64 flex-col bg-gradient-to-b from-neutral-950 via-neutral-950 to-neutral-900 text-white transition-transform lg:visible lg:translate-x-0 ${
          open ? 'visible translate-x-0' : 'invisible -translate-x-full'
        }`}
      >
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
          <div className="aurora absolute -top-28 -left-20 size-72 rounded-full bg-accent/35 blur-3xl" />
          <div className="aurora absolute -right-24 bottom-10 size-72 rounded-full bg-aqua/15 blur-3xl [animation-delay:-8s]" />
          <div className="absolute inset-0 opacity-[0.05] [background-image:linear-gradient(#fff_1px,transparent_1px),linear-gradient(90deg,#fff_1px,transparent_1px)] [background-size:32px_32px]" />
        </div>

        <div className="relative flex h-16 shrink-0 items-center justify-between border-b border-white/10 px-5">
          <Logo tone="light" size={30} />
          <IconButton icon="close" look="on-dark" large label="Close menu" className="lg:hidden" onClick={onClose} />
        </div>

        <nav aria-label="Pages" className="relative flex-1 px-3 pt-6">
          <ul className="space-y-1">
            {NAV.filter((item) => canSave || !item.needsAccount).map((item) => {
              const active = item.id === page
              return (
                <li key={item.id}>
                  <NavItem icon={item.icon} label={item.label} active={active} onClick={() => onNavigate(item.id)} data-tour={`nav-${item.id}`} />
                </li>
              )
            })}
          </ul>
        </nav>

        <div className="relative px-3 pb-4">
          <NavItem icon="support" label="Support" active={page === 'support'} onClick={() => onNavigate('support')} data-tour="nav-support" />
        </div>

        <p className="relative border-t border-white/10 p-5 text-xs leading-relaxed text-neutral-500">
        </p>
      </aside>
    </>
  )
}
