import type { Label, Priority } from '../types/brief'
import { Icon } from './Icon'

/**
 * Status is shown three ways at once, so it never depends on colour alone: a symbol (check, ?, dash),
 * the outline (solid, solid, dashed) and the colour (green, amber, grey).
 */
const LABEL_STYLES: Record<Label, { light: string; dark: string }> = {
  confirmed: {
    light: 'border-2 border-emerald-600 bg-emerald-50 text-emerald-800',
    dark: 'border-2 border-emerald-400/30 bg-emerald-400/15 text-emerald-300',
  },
  unclear: {
    light: 'border-2 border-amber-600 bg-amber-50 text-amber-800',
    dark: 'border-2 border-amber-400/30 bg-amber-400/15 text-amber-300',
  },
  missing: {
    light: 'border-2 border-dashed border-slate-400 bg-slate-50 text-slate-600',
    dark: 'border-2 border-dashed border-slate-500 bg-transparent text-slate-300',
  },
}

const PRIORITY_STYLES: Record<Priority, string> = {
  critical: 'border border-rose-200 bg-rose-50 text-rose-700',
  important: 'border border-accent/30 bg-accent-soft text-accent-deep',
  optional: 'border border-neutral-200 bg-neutral-50 text-neutral-500',
}

export function LabelBadge({ label, onDark = false }: { label: Label; onDark?: boolean }) {
  const style = LABEL_STYLES[label][onDark ? 'dark' : 'light']
  return (
    <span
      className={`inline-flex min-w-[5.75rem] shrink-0 items-center justify-center gap-1 brick-pop rounded-md px-2.5 py-0.5 text-xs font-semibold capitalize ${style}`}
    >
      {label === 'confirmed' && <Icon name="check" className="size-3" />}
      {label === 'unclear' && <span aria-hidden="true">?</span>}
      {label === 'missing' && <span aria-hidden="true">–</span>}
      {label}
    </span>
  )
}

/** Marks a question that comes from a conflict in the request. Solid red: it outranks everything else. */
export function ConflictBadge() {
  return (
    <span className="inline-block w-[5.5rem] shrink-0 rounded-md border border-rose-600 bg-rose-600 px-1.5 py-0.5 text-center text-[10px] font-semibold tracking-wider text-white uppercase">
      Conflict
    </span>
  )
}

/** Marks a question about something a date or plan depends on. */
export function RiskBadge() {
  return (
    <span className="inline-block w-[5.5rem] shrink-0 rounded-md border border-amber-600 bg-amber-50 px-1.5 py-0.5 text-center text-[10px] font-semibold tracking-wider text-amber-900 uppercase">
      Risk
    </span>
  )
}

/** Marks a question that comes from a vague word. Dashed: it matters less than a gap or a conflict. */
export function VagueBadge() {
  return (
    <span className="inline-block w-[5.5rem] shrink-0 rounded-md border border-dashed border-accent/50 bg-accent-soft px-1.5 py-0.5 text-center text-[10px] font-semibold tracking-wider text-accent-deep uppercase">
      Vague
    </span>
  )
}

export function PriorityBadge({ priority }: { priority: Priority }) {
  return (
    <span
      className={`inline-block w-[5.5rem] shrink-0 rounded-md px-1.5 py-0.5 text-center text-[10px] font-semibold tracking-wider uppercase ${PRIORITY_STYLES[priority]}`}
    >
      {priority}
    </span>
  )
}
