// Which highlighted span owns a piece of the client's text, when spans from different fields overlap.
// Types only, so this file runs under plain Node as well (see tests/).

export interface ItemSpan {
  start: number
  end: number
  field: string
  label: string
}

/** Every span that covers the piece [from, to). */
export function covering<T extends ItemSpan>(spans: T[], from: number, to: number): T[] {
  return spans.filter((s) => s.start <= from && to <= s.end)
}

/**
 * The span a piece is drawn as. The selected field wins, so choosing a decision highlights all of its
 * words even where another decision cites the same words; otherwise the first span (by start) is used.
 */
export function pickSpan<T extends ItemSpan>(spans: T[], selectedField: string | null): T | undefined {
  return spans.find((s) => s.field === selectedField) ?? spans[0]
}
