import type { AnalyzeResponse, Ask } from '../types/brief'
import { dayToIso } from './replies.ts'

// Only types and a date helper are imported, so this file runs under plain Node as well (see tests/).

/**
 * Add a dated "asked" entry to the History of every decision a recorded ask covered. This only adds to
 * the record: it changes no label, and the original analysis is never altered.
 */
export function applyAsks(brief: AnalyzeResponse, asks: Ask[]): AnalyzeResponse {
  if (asks.length === 0) return brief
  return {
    ...brief,
    items: brief.items.map((item) => {
      const mine = asks.filter((a) => a.fields.includes(item.field))
      if (mine.length === 0) return item
      return {
        ...item,
        history: [
          ...item.history,
          ...mine.map((a) => ({
            at: dayToIso(a.sent_on),
            kind: 'asked' as const,
            source: 'recorded by you',
            evidence: null,
            recordedAt: a.at,
          })),
        ],
      }
    }),
  }
}
