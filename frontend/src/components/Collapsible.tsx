import { useState, type ReactNode } from 'react'
import { Button } from '../widgets'

/**
 * A panel that stays folded away until it is wanted. It stays mounted while folded, so whatever was
 * typed into it is still there when it is opened again.
 */
export function Collapsible({ id, title, hint, defaultOpen = false, children }: { id?: string; title: string; hint: string; defaultOpen?: boolean; children: ReactNode }) {
  const [open, setOpen] = useState(defaultOpen)
  return (
    <div id={id} className="scroll-mt-20">
      <div className={`card flex flex-wrap items-center justify-between gap-3 px-5 py-3 ${open ? 'mb-3' : ''}`}>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold">{title}</p>
          <p className="text-xs text-neutral-600">{hint}</p>
        </div>
        <Button size="sm" onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-label={`${open ? 'Hide' : 'Show'}: ${title}`}>
          {open ? 'Hide' : 'Show'}
        </Button>
      </div>
      <div className={open ? '' : 'hidden'}>{children}</div>
    </div>
  )
}
