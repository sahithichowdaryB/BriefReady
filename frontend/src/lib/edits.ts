import type { AnalyzeResponse, BriefItem, Contradiction, Label, ScopeCheck, Template, VagueTerm } from '../types/brief'

/** What the freelancer changed on one item. A missing key means "left as analysed". */
export interface ItemEdit {
  label?: Label
  summary?: string
  /** Don't put this item's question in the list or the email. */
  skipQuestion?: boolean
  /** For a conflict or a vague word (see conflictKey, vagueKey): the user says it is fine as it is. */
  dismissed?: boolean
  /** For the brief's "message sent on" setting (see sentOnKey): the day, as YYYY-MM-DD. */
  day?: string
  /** For a kept scope check (see scopeKey): the later message and what in it went beyond the agreement. */
  scope?: ScopeCheck
  /** When the user last made this change (ISO). Stamped by the app; absent on edits saved before dates were kept. */
  at?: string
}

export type Edits = Record<string, ItemEdit>

/** Where a conflict's edit is kept in Edits, alongside the per-field edits and never clashing with a field id. */
export const conflictKey = (id: string) => `conflict:${id}`
export const vagueKey = (id: string) => `vague:${id}`
/** The day the client's message was sent, kept with the brief's edits so it needs no extra database column. */
export const sentOnKey = 'meta:sent_on'

export interface ViewItem extends BriefItem {
  edited: boolean
  /** Confirmed by the freelancer with no quote from the client (for example, learned on a call). */
  addedByYou: boolean
}

export interface ViewContradiction extends Contradiction {
  dismissed: boolean
}

export interface ViewVague extends VagueTerm {
  dismissed: boolean
}

export interface ViewBrief extends Omit<AnalyzeResponse, 'contradictions' | 'vague_terms'> {
  items: ViewItem[]
  contradictions: ViewContradiction[]
  vagueTerms: ViewVague[]
}

/** The analysis with the freelancer's edits applied. The analysis itself is never changed. */
export function applyEdits(brief: AnalyzeResponse, edits: Edits, templates: Template[]): ViewBrief {
  const template = templates.find((t) => t.id === brief.template_id)

  const items = brief.items.map((item): ViewItem => {
    const edit = edits[item.field]
    if (!edit) return { ...item, edited: false, addedByYou: false }

    const label = edit.label ?? item.label
    const summary = edit.summary === undefined ? item.summary : edit.summary.trim() || null
    const askAbout = label !== 'confirmed' && !edit.skipQuestion
    const templateQuestion = template?.fields.find((f) => f.id === item.field)?.question ?? null

    return {
      ...item,
      label,
      summary,
      question: askAbout ? (item.question ?? templateQuestion) : null,
      edited: true,
      addedByYou: label === 'confirmed' && item.evidence.length === 0 && !item.answers?.length,
    }
  })

  const contradictions = (brief.contradictions ?? []).map(
    (c): ViewContradiction => ({ ...c, dismissed: edits[conflictKey(c.id)]?.dismissed === true }),
  )

  const vagueTerms = (brief.vague_terms ?? []).map(
    (v): ViewVague => ({ ...v, dismissed: edits[vagueKey(v.id)]?.dismissed === true }),
  )

  return {
    ...brief,
    items,
    contradictions,
    vagueTerms,
    completeness: { ...brief.completeness, settled: items.filter((i) => i.label === 'confirmed').length },
  }
}
