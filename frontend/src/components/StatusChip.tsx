import type { StatusKind } from '../lib/status'

const LOOK: Record<StatusKind, string> = {
  // Needs you: solid, glowing, with a live dot.
  replied: 'border-transparent bg-gradient-to-r from-accent to-accent-deep text-white shadow-[0_6px_14px_-6px_rgb(109_94_252/0.8)]',
  // Done: green.
  settled: 'border-emerald-200 bg-emerald-50 text-emerald-700',
  // Nothing to do until the client answers: amber.
  waiting: 'border-amber-200 bg-amber-50 text-amber-700',
  // Not started: dashed.
  new: 'border-dashed border-neutral-300 bg-neutral-50 text-neutral-500',
}

/** Where a brief stands, as a small label. */
export function StatusChip({ kind, label }: { kind: StatusKind; label: string }) {
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold tracking-wide ${LOOK[kind]}`}>
      {kind === 'settled' && <span aria-hidden="true">✓</span>}
      {kind === 'replied' && <span aria-hidden="true" className="size-1.5 animate-pulse rounded-full bg-white" />}
      {label}
    </span>
  )
}
