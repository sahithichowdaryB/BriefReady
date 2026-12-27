import type { AnalyzeResponse } from '../types/brief'
import results from './sample-results.json' with { type: 'json' }
import source from './samples.json' with { type: 'json' }

/** A made-up client request the demo offers. */
export interface Sample {
  id: string
  label: string
  text: string
}

/** In the order offered: the first is the one already filled in. */
export const SAMPLES: Sample[] = source.samples
/** The request behind the finished brief every new demo workspace starts with. */
export const SEED: Sample = source.seed

/** The sample this text is, unchanged, or null for anything the visitor wrote or edited. */
export const sampleFor = (text: string): Sample | null => SAMPLES.find((s) => s.text.trim() === text.trim()) ?? null

/**
 * The kept analysis of a sample (real pipeline output, made by backend/scripts/build_samples.py),
 * dated now. Always label it as prepared where it stands in for a live analysis.
 */
export function preparedResult(id: string, now = new Date().toISOString()): AnalyzeResponse {
  const found = (results as unknown as Record<string, AnalyzeResponse>)[id]
  const copy = structuredClone(found)
  for (const item of copy.items) {
    if (item.settled_at) item.settled_at = now
    for (const event of item.history) event.at = now
  }
  return copy
}
