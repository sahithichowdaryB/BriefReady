import { kindOf } from './problems.ts'
import type { Label, Priority, ScopeCheck } from '../types/brief'
import type { ViewBrief, ViewItem } from './edits'
import { dayOf } from './replies.ts'
import { CATEGORY_LABEL } from './vague.ts'

// Only types are imported above, so this file runs under plain Node as well (see tests/).

export interface ExportItem {
  label: string
  status: Label
  priority: Priority
  summary: string | null
  /** The client's own words behind this item. Empty for an item the user added. */
  quotes: string[]
  /** What the client said later, in replies the user applied. */
  answers: { on: string; quote: string }[]
  /** What the client left open (open items only). */
  unsettled: string | null
  /** The question for the client, if one is being asked. */
  question: string | null
  /** Confirmed by the user, with no quote from the client. */
  addedByYou: boolean
  /** The user changed the status or wording, so the summary may say more than the quotes do. */
  edited: boolean
}

/** Two statements of the client's that cannot both stand. */
export interface ExportConflict {
  kind: 'Conflict' | 'Risk'
  summary: string
  /** The two statements, in the order they appear. */
  quotes: string[]
  question: string | null
}

/** A vague word in the client's request, and what to ask about it. */
export interface ExportVague {
  term: string
  /** What kind of vagueness, for example "The look". */
  kind: string
  /** The client's own words at each place the term appears. */
  quotes: string[]
  question: string | null
  /** The decision whose question already asks about it, if any. */
  coveredBy: string | null
}

/** Something the client asked for after the brief was agreed, from a scope check the user kept. */
export interface ExportExtra {
  /** The day the client wrote the message. */
  on: string
  kind: 'Beyond the agreement' | 'Changes something agreed'
  summary: string
  /** The agreed decision it alters, if it alters one. */
  alters: string | null
  /** The client's own words in that message. */
  quotes: string[]
}

/** The brief as a document: the one description the PDF is made from. */
export interface BriefExport {
  title: string
  objective: string
  date: string
  checklist: string
  settled: number
  total: number
  /** Conflicts the user has not dismissed. */
  conflicts: ExportConflict[]
  /** The checklist: Confirmed items only. */
  confirmed: ExportItem[]
  /** Open items with a question, split by how much they hold up a quote. */
  needed: ExportItem[]
  helpful: ExportItem[]
  /** Open items the user chose not to ask about. */
  notAsked: ExportItem[]
  /** Later requests from the scope checks the user kept. Never part of what is confirmed. */
  extras: ExportExtra[]
  /** Vague words the user has not marked as fine. */
  vague: ExportVague[]
  /** The client's (redacted) request, when the user chose to include it. */
  sourceText: string | null
}

export const DISCLAIMER =
  "A draft brief is not a contract and not legal advice. Confirmed items are quoted from the client's own words unless marked as added by you."

const collapse = (text: string) => text.replace(/\s+/g, ' ').trim()
const capitalise = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)

function toExportItem(item: ViewItem): ExportItem {
  const quotes = [...new Set(item.evidence.map((e) => collapse(e.quote)).filter(Boolean))]
  return {
    label: item.field_label,
    status: item.label,
    priority: item.priority,
    summary: item.summary ? collapse(item.summary) : null,
    quotes,
    answers: (item.answers ?? []).flatMap((a) => a.evidence.map((ev) => ({ on: dayOf(a.receivedOn), quote: collapse(ev.quote) }))),
    // After an edit the analysis's note about what was unclear is out of date, so it is left out.
    unsettled: item.label !== 'confirmed' && !item.edited && item.ambiguity ? collapse(item.ambiguity) : null,
    question: item.question ? collapse(item.question) : null,
    addedByYou: item.addedByYou,
    edited: item.edited,
  }
}

export function buildExport(
  brief: ViewBrief,
  sourceText: string,
  options: { includeSource: boolean; date: Date; scopeChecks?: ScopeCheck[] },
): BriefExport {
  const items = brief.items.map(toExportItem)
  const open = items.filter((i) => i.status !== 'confirmed')

  return {
    title: capitalise(brief.project_type.trim() || 'Untitled brief'),
    objective: collapse(brief.objective),
    date: options.date.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }),
    checklist:
      brief.template_id === 'general'
        ? 'the general checklist'
        : `the ${brief.template_name} checklist`,
    settled: brief.completeness.settled,
    total: brief.completeness.total,
    conflicts: (brief.contradictions ?? [])
      .filter((c) => !c.dismissed)
      .map((c) => ({
        kind: kindOf(c) === 'risk' ? ('Risk' as const) : ('Conflict' as const),
        summary: collapse(c.summary),
        quotes: c.evidence.map((ev) => collapse(ev.quote)),
        question: c.question ? collapse(c.question) : null,
      })),
    confirmed: items.filter((i) => i.status === 'confirmed'),
    needed: open.filter((i) => i.question && i.priority === 'critical'),
    helpful: open.filter((i) => i.question && i.priority !== 'critical'),
    notAsked: open.filter((i) => !i.question),
    extras: (options.scopeChecks ?? []).flatMap((check) =>
      check.flags.map((f) => ({
        on: dayOf(check.received_on),
        kind: f.kind === 'changes' ? ('Changes something agreed' as const) : ('Beyond the agreement' as const),
        summary: collapse(f.summary),
        alters: f.kind === 'changes' && f.related_field ? (brief.items.find((i) => i.field === f.related_field)?.field_label ?? null) : null,
        quotes: [...new Set(f.evidence.map((ev) => collapse(ev.quote)).filter(Boolean))],
      })),
    ),
    vague: (brief.vagueTerms ?? [])
      .filter((v) => !v.dismissed && !v.resolved)
      .map((v) => ({
        term: v.term,
        kind: CATEGORY_LABEL[v.category],
        quotes: [...new Set(v.spans.map((s) => collapse(s.quote)))],
        question: v.question ? collapse(v.question) : null,
        coveredBy: v.covered_by ? (brief.items.find((i) => i.field === v.covered_by)?.field_label ?? null) : null,
      })),
    sourceText: options.includeSource ? sourceText.trim() || null : null,
  }
}

/** A file name for the download, and the title the browser suggests when saving as PDF. */
export function fileStem(doc: BriefExport, date: Date): string {
  let slug = doc.title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
  if (slug.length > 50) {
    // Cut at a whole word, not in the middle of one.
    slug = slug.slice(0, 50)
    const lastWord = slug.lastIndexOf('-')
    if (lastWord > 20) slug = slug.slice(0, lastWord)
    slug = slug.replace(/-+$/, '')
  }
  const day = date.toISOString().slice(0, 10)
  return slug ? `brief-${slug}-${day}` : `brief-${day}`
}
