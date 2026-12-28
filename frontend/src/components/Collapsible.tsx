import { useId, useState, type ReactNode } from 'react'
import { Button } from '../widgets'

/**
 * A card that stays folded away until it is wanted. What is in it stays mounted while folded, so whatever
 * was typed there is still there when it is opened again.
 */
export function Collapsible({ id, title, hint, defaultOpen = false, openFor = null, children }: { id?: string; title: string; hint: string; defaultOpen?: boolean; /** Opens the card whenever this becomes something new. */ openFor?: string | null; children: ReactNode }) {
  const [open, setOpen] = useState(defaultOpen || openFor !== null)
  const [seen, setSeen] = useState(openFor)
  if (openFor !== seen) {
    setSeen(openFor)
    if (openFor !== null) setOpen(true)
  }
  const body = useId()
  return (
    <section id={id} aria-label={title} className="card scroll-mt-20">
      <div className="flex items-center justify-between gap-3 px-5 py-4">
        <div className="min-w-0">
          <h2 className="text-sm font-semibold">{title}</h2>
          <p className="text-xs text-neutral-600">{hint}</p>
        </div>
        <Button size="sm" onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-controls={body} aria-label={`${open ? 'Hide' : 'Show'}: ${title}`}>
          {open ? 'Hide' : 'Show'}
        </Button>
      </div>
      <div id={body} className={open ? 'border-t border-neutral-100 px-5 pt-1 pb-5' : 'hidden'}>
        {children}
      </div>
    </section>
  )
}
