import type { StatusKind } from '../lib/status'

const LOOK: Record<StatusKind, string> = {
  // Needs you: solid, glowing, with a live dot.
  replied: 'border-ink bg-accent text-white',
  // Done: green.
  settled: 'border-emerald-600 bg-emerald-50 text-emerald-800',
  // Nothing to do until the client answers: amber.
  waiting: 'border-amber-600 bg-amber-50 text-amber-800',
  // Not started: dashed.
  new: 'border-dashed border-neutral-400 bg-neutral-50 text-neutral-500',
}

/** Where a brief stands, as a small label. */
export function StatusChip({ kind, label }: { kind: StatusKind; label: string }) {
  return (
    <span className={`inline-flex items-center gap-1.5 brick-pop rounded-md border-2 px-2.5 py-0.5 text-[11px] font-semibold tracking-wide ${LOOK[kind]}`}>
      {kind === 'settled' && <span aria-hidden="true">✓</span>}
      {kind === 'replied' && <span aria-hidden="true" className="size-1.5 animate-pulse rounded-full bg-white" />}
      {label}
    </span>
  )
}
