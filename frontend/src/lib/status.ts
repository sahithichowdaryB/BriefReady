import type { AnalyzeResponse, Ask, Reply } from '../types/brief'
import { applyDates, sentOnOf } from './dates.ts'
import { applyEdits, type Edits } from './edits.ts'
import { applyReplies, dayOf, receivedOn } from './replies.ts'

/**
 * Where a brief stands. Nothing here is stored: it is worked out, every time, from what is already
 * kept with the brief (the decisions, the days you asked, the replies), so it can never disagree with
 * the brief itself.
 *
 *   settled   every decision is settled
 *   replied   the client has replied since you last asked: there is something to read and act on
 *   waiting   you asked and the client has not replied since
 *   new       no questions recorded yet
 */
export type StatusKind = 'new' | 'waiting' | 'replied' | 'settled'

export interface Progress {
  settled: number
  total: number
}

export interface BriefStatus {
  kind: StatusKind
  /** Short, for a chip. */
  label: string
  /** One line of detail, for under the title. */
  detail: string
}

const latest = (days: string[]) => days.reduce((a, b) => (b > a ? b : a), '')

/** `waitingDay` is the day the client answered through a link, while those answers have not been applied or put aside. */
export function statusOf({ settled, total }: Progress, asked: Ask[], replies: Reply[], waitingDay: string | null = null): BriefStatus {
  if (total > 0 && settled >= total) {
    return { kind: 'settled', label: 'All settled', detail: `All ${total} decisions are settled.` }
  }
  const open = `${total - settled} unsettled`
  if (waitingDay) {
    return { kind: 'replied', label: 'Reply received', detail: `Client answered your link ${dayOf(waitingDay)}. Their answers are ready to apply. ${open}.` }
  }
  const lastAsk = latest(asked.map((a) => a.sent_on))
  const lastReply = latest(replies.map(receivedOn))

  // A reply on the same day as the ask counts as the answer to it.
  if (lastReply && lastReply >= lastAsk) {
    return { kind: 'replied', label: 'Reply received', detail: `Client replied ${dayOf(lastReply)}. ${open}.` }
  }
  if (lastAsk) {
    return { kind: 'waiting', label: 'Waiting for reply', detail: `You asked ${dayOf(lastAsk)}. ${open}.` }
  }
  return { kind: 'new', label: 'Not asked yet', detail: `${open}. Once you send the questions, press Record that I asked.` }
}

/** How many briefs are in each state, for the tiles above the list. A brief that could not be read counts only in the total. */
export function tally(statuses: (StatusKind | null)[]): Record<StatusKind, number> & { total: number } {
  const counts = { new: 0, waiting: 0, replied: 0, settled: 0, total: statuses.length }
  for (const kind of statuses) if (kind) counts[kind]++
  return counts
}

/** How many decisions are settled once the client's replies and your edits are counted, and the status that follows. */
export function summarise(analysis: AnalyzeResponse, edits: Edits, replies: Reply[], asked: Ask[], waitingDay: string | null = null) {
  // Templates only supply the wording of added questions, which does not change what is settled.
  const view = applyEdits(applyDates(applyReplies(analysis, replies), sentOnOf(analysis, edits)), edits, [])
  const progress: Progress = { settled: view.completeness.settled, total: view.completeness.total }
  return { progress, status: statusOf(progress, asked, replies, waitingDay) }
}
