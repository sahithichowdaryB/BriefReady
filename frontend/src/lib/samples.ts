import type { AnalyzeResponse } from '../types/brief'
import results from './sample-results.json' with { type: 'json' }
import source from './samples.json' with { type: 'json' }

/** A made-up client request the demo offers. */
export interface Sample {
  id: string
  label: string
  text: string
  /** The text once the browser has taken the contact details out, where there are any. */
  redacted?: string
}

/** A made-up message to try: a client's reply, or a later request. */
export interface SampleText {
  label: string
  text: string
}

export interface FollowUps {
  replies: SampleText[]
  messages: SampleText[]
}

/** In the order offered: the first is the one already filled in. */
export const SAMPLES: Sample[] = source.samples
/** The request behind the finished brief every new demo workspace starts with. */
export const SEED: Sample = source.seed

/** The sample this text is, unchanged, or null for anything the visitor wrote or edited. */
export const sampleFor = (text: string): Sample | null => SAMPLES.find((s) => isText(s, text)) ?? null

/** Whether this is the sample's text, before or after redaction. */
const isText = (s: Sample, text: string) => [s.text, s.redacted].some((t) => t?.trim() === text.trim())

/** What the client of this request might write next. A request that is not a sample gets answers that suit any project. */
export function followUpsFor(text: string): FollowUps {
  const all: Record<string, FollowUps> = source.followUps
  return all[[...SAMPLES, SEED].find((s) => isText(s, text))?.id ?? 'other']
}

/** A short made-up call to try voice input with, and what it says, for when it cannot be transcribed live. */
export const RECORDING: { file: string; transcript: string } = source.recording

/** Ways to reword the email. */
export const REWORDINGS: SampleText[] = [
  { label: 'Shorter', text: 'Make it shorter' },
  { label: 'Friendlier', text: 'Make it friendlier' },
  { label: 'More formal', text: 'Make it more formal' },
]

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
