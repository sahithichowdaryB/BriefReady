import type { AnalyzeResponse, BriefItem, ItemAnswer, OpenField, Reply } from '../types/brief'

const DAY = /^(\d{4})-(\d{2})-(\d{2})$/

// Only types are imported, so this file runs under plain Node as well (see tests/).

/**
 * Layer the client's replies onto a brief. The analysis itself is never changed: this builds a new
 * brief, so removing a reply puts everything back exactly as it was. Replies only ever move an open
 * decision forward (missing -> unclear -> confirmed); the user's own edits are applied afterwards
 * and always have the last word.
 */
export function applyReplies(brief: AnalyzeResponse, replies: Reply[]): AnalyzeResponse {
  if (replies.length === 0) return brief

  const items = brief.items.map((item): BriefItem => {
    // In the order the client wrote them, whatever order they were entered in.
    const answers: ItemAnswer[] = replies
      .flatMap((r) =>
        r.answers
          .filter((a) => a.field === item.field)
          .map((a) => ({ ...a, replyId: r.id, at: r.at, receivedOn: receivedOn(r) })),
      )
      .sort((a, b) => a.receivedOn.localeCompare(b.receivedOn) || a.at.localeCompare(b.at))
    if (answers.length === 0 || item.label === 'confirmed') return item

    const confirmed = answers.filter((a) => a.label === 'confirmed')
    const label = confirmed.length > 0 ? 'confirmed' : 'unclear' // an answer, even a half one, moves "missing" on
    const latest = (confirmed.length > 0 ? confirmed : answers).at(-1) as ItemAnswer

    return {
      ...item,
      label,
      summary: latest.summary || item.summary,
      ambiguity: label === 'confirmed' ? null : (latest.ambiguity ?? item.ambiguity),
      question: label === 'confirmed' ? null : item.question,
      settled_at: label === 'confirmed' ? dayToIso(latest.receivedOn) : item.settled_at,
      answers,
      history: [
        ...item.history,
        ...answers.map((a) => ({
          at: dayToIso(a.receivedOn),
          kind: 'answered' as const,
          source: 'client reply',
          evidence: a.evidence[0] ?? null,
          recordedAt: a.at,
          change: { from: a.from ?? item.label, to: a.label },
        })),
      ],
    }
  })

  return {
    ...brief,
    items,
    completeness: { ...brief.completeness, settled: items.filter((i) => i.label === 'confirmed').length },
  }
}

/** The decisions still open, in the form the server wants them to match a reply against. */
export function openFieldsOf(items: BriefItem[]): OpenField[] {
  return items
    .filter((i) => i.label !== 'confirmed')
    .map((i) => ({
      field: i.field,
      label: i.label as 'unclear' | 'missing',
      ambiguity: i.ambiguity,
      asked: i.question,
    }))
}

/** A moment as a date, for example the time the app recorded something. */
export const dateOf = (iso: string) =>
  new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })

// --- dates -----------------------------------------------------------------------------------------------
// A reply carries two: the day the client wrote it (chosen by the user), and the moment the app recorded it.

const pad = (n: number) => String(n).padStart(2, '0')

/** Today, as a YYYY-MM-DD day in the user's own time zone. */
export function todayDay(now: Date = new Date()): string {
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`
}

/** A real calendar day, written YYYY-MM-DD. */
export function isDay(value: unknown): value is string {
  if (typeof value !== 'string') return false
  const m = DAY.exec(value)
  if (!m) return false
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])]
  const date = new Date(y, mo - 1, d)
  return date.getFullYear() === y && date.getMonth() === mo - 1 && date.getDate() === d
}

/** A day the user may give for a reply: a real one, and not in the future. */
export const isValidReceivedDay = (value: unknown, now: Date = new Date()): value is string =>
  isDay(value) && value <= todayDay(now)

/** The day a reply was received. Older replies, saved before this was asked, fall back to the day they were recorded. */
export function receivedOn(reply: Pick<Reply, 'at' | 'received_on'>): string {
  if (isDay(reply.received_on)) return reply.received_on
  return todayDay(new Date(reply.at))
}

/** A day as a moment (midday, local), so it sorts and shows as that day wherever it is read. */
export function dayToIso(day: string): string {
  const [y, m, d] = day.split('-').map(Number)
  return new Date(y, m - 1, d, 12).toISOString()
}

/** "22 December 2026" for a YYYY-MM-DD day. */
export const dayOf = (day: string) =>
  new Date(`${day}T12:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })
