import type { AnalyzeResponse, Ask, Reply } from '../types/brief'
import type { Edits } from './edits.ts'
import { conflictKey, vagueKey } from './edits.ts'
import { countProblems, kindOf } from './problems.ts'
import { flagLine, scopeKey } from './scope.ts'
import { dayToIso, receivedOn } from './replies.ts'

// Only types and small helpers are imported, so this file runs under plain Node as well (see tests/).

export type TimelineKind = 'analysed' | 'asked' | 'replied' | 'changed' | 'dismissed' | 'scope'

export interface TimelineEvent {
  id: string
  /** When it happened (ISO). Null when no date was kept (edits made before dates were recorded). */
  at: string | null
  kind: TimelineKind
  title: string
  /** What happened, one line each. */
  lines: string[]
  /** The client's own words, for a reply. */
  quotes: string[]
  /** When the app recorded it, if that is a different moment from `at`. */
  recordedAt?: string
  /** Set on an "asked" entry the user recorded, so it can be removed. */
  askId?: string
}

export interface HistoryInput {
  /** The brief exactly as it was analysed. */
  analysis: AnalyzeResponse
  /** The brief after the client's replies, before the user's own edits (so a change can say what it changed from). */
  current: AnalyzeResponse
  replies: Reply[]
  asks: Ask[]
  edits: Edits
}

const KIND_ORDER: Record<TimelineKind, number> = { analysed: 0, asked: 1, replied: 2, changed: 3, dismissed: 3, scope: 3 }
const capital = (word: string) => word.charAt(0).toUpperCase() + word.slice(1)

/**
 * The whole story of a brief, oldest first: when it was analysed, when the client was asked, what
 * they replied and when, and what the user changed. Built only from what has been kept, so every
 * entry is real; edits with no date go last, under "no date recorded".
 */
export function buildTimeline({ analysis, current, replies, asks, edits }: HistoryInput): TimelineEvent[] {
  const labelOf = (field: string) => analysis.items.find((i) => i.field === field)?.field_label ?? field
  const events: TimelineEvent[] = []

  // 1 · Analysed: when each gap was found.
  const foundAt = analysis.items.flatMap((i) => i.history.filter((e) => e.kind === 'found').map((e) => e.at)).sort()[0] ?? null
  const count = (label: string) => analysis.items.filter((i) => i.label === label).length
  const lines = [`${analysis.items.length} decisions checked: ${count('confirmed')} settled, ${count('unclear')} unclear, ${count('missing')} missing.`]
  if ((analysis.contradictions ?? []).length) lines.push(`${countProblems(analysis.contradictions!)} found in the request.`)
  if ((analysis.vague_terms ?? []).length) lines.push(`${analysis.vague_terms!.length} vague word${analysis.vague_terms!.length === 1 ? '' : 's'} flagged.`)
  events.push({ id: 'analysed', at: foundAt, kind: 'analysed', title: 'Request analysed', lines, quotes: [] })

  // 2 · Asked: the questions the user sent.
  for (const ask of asks) {
    events.push({
      id: `ask:${ask.id}`,
      at: dayToIso(ask.sent_on),
      kind: 'asked',
      title: 'Questions sent to the client',
      lines: [`Asked about: ${ask.fields.map(labelOf).join(', ')}.`],
      quotes: [],
      recordedAt: ask.at,
      askId: ask.id,
    })
  }

  // 3 · Replied: what the client said, on the day they wrote it.
  for (const reply of replies) {
    events.push({
      id: `reply:${reply.id}`,
      at: dayToIso(receivedOn(reply)),
      kind: 'replied',
      title: reply.link_id ? 'Client replied through your link' : 'Client replied',
      lines: reply.answers.map((a) => `${labelOf(a.field)}: ${a.from ? `${capital(a.from)} → ` : ''}${capital(a.label)}`),
      quotes: reply.answers.flatMap((a) => (a.evidence[0] ? [a.evidence[0].quote] : [])),
      recordedAt: reply.at,
    })
  }

  // 4 · Changed: what the user decided. Only the last change to each is kept, so this is "last changed".
  for (const [key, edit] of Object.entries(edits)) {
    if (key.startsWith(conflictKey(''))) {
      if (!edit.dismissed) continue
      const conflict = (analysis.contradictions ?? []).find((c) => conflictKey(c.id) === key)
      events.push({ id: key, at: edit.at ?? null, kind: 'dismissed', title: `You dismissed a ${conflict ? kindOf(conflict) : 'conflict'}`, lines: conflict ? [conflict.summary] : [], quotes: [] })
    } else if (key.startsWith(scopeKey(''))) {
      const check = edit.scope
      if (!check) continue
      const n = check.flags.length
      events.push({
        id: key,
        at: dayToIso(check.received_on),
        kind: 'scope',
        title: n === 0 ? 'A new message was checked: nothing beyond the agreement' : `A new message was checked: ${n} ${n === 1 ? 'request goes' : 'requests go'} beyond the agreement`,
        lines: check.flags.map((f) => flagLine(f, labelOf)),
        quotes: check.flags.flatMap((f) => (f.evidence[0] ? [f.evidence[0].quote] : [])),
        recordedAt: check.at,
      })
    } else if (key.startsWith(vagueKey(''))) {
      if (!edit.dismissed) continue
      const term = (analysis.vague_terms ?? []).find((v) => vagueKey(v.id) === key)
      events.push({ id: key, at: edit.at ?? null, kind: 'dismissed', title: `You marked “${term?.term ?? 'a vague word'}” as fine as it is`, lines: [], quotes: [] })
    } else {
      const item = current.items.find((i) => i.field === key)
      if (!item) continue
      const changes: string[] = []
      if (edit.label !== undefined && edit.label !== item.label) changes.push(`Status: ${capital(item.label)} → ${capital(edit.label)}`)
      if (edit.summary !== undefined && edit.summary.trim() !== (item.summary ?? '').trim()) changes.push('Wording changed.')
      if (edit.skipQuestion) changes.push('Marked “don’t ask the client”.')
      if (changes.length === 0) continue
      events.push({ id: `edit:${key}`, at: edit.at ?? null, kind: 'changed', title: `You changed ${item.field_label}`, lines: changes, quotes: [] })
    }
  }

  const dated = events.filter((e) => e.at !== null).sort((a, b) => a.at!.localeCompare(b.at!) || KIND_ORDER[a.kind] - KIND_ORDER[b.kind])
  return [...dated, ...events.filter((e) => e.at === null)]
}
