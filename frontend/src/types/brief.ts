// Mirrors backend/app/schemas/brief.py. Keep the two in step.

export type Label = 'confirmed' | 'unclear' | 'missing'
export type Priority = 'critical' | 'important' | 'optional'
export type EventKind = 'found' | 'asked' | 'answered' | 'changed' | 'out_of_scope'

export interface Evidence {
  quote: string
  start: number
  end: number
  score: number
}

export interface ProvenanceEvent {
  /** When it happened (for a client's reply: the day they wrote it). */
  at: string
  kind: EventKind
  source: string
  evidence: Evidence | null
  /** When the app recorded it, if that is a different moment from `at`. */
  recordedAt?: string
  /** What it did to the decision, for an answer. */
  change?: { from: string; to: string }
}

/** What a client's reply says about one decision that was open (proposed, then applied by the user). */
export interface ReplyAnswer {
  field: string
  label: 'confirmed' | 'unclear'
  summary: string
  /** Verbatim spans of the REPLY: the offsets index into that reply's text, not the original request. */
  evidence: Evidence[]
  ambiguity: string | null
  /** What the decision was before this answer moved it. Absent on older replies. */
  from?: 'missing' | 'unclear'
}

/** A request in a later message from the client that goes beyond what was agreed. */
export interface ScopeFlag {
  /** outside: the brief does not cover it. changes: it alters an agreed item (see related_field). */
  kind: 'outside' | 'changes'
  summary: string
  /** Verbatim spans of that message: the offsets index into the checked message's text, not the original request. */
  evidence: Evidence[]
  related_field: string | null
}

/** A later message from the client, checked against the agreed items and kept with the brief by the user. */
export interface ScopeCheck {
  id: string
  /** When the app recorded it (ISO). Set automatically. */
  at: string
  /** The day the client wrote the message (YYYY-MM-DD). */
  received_on: string
  /** The redacted message that was checked. */
  text: string
  flags: ScopeFlag[]
}

/** One agreed (Confirmed) item, as sent to be compared with a later message. */
export interface AgreedItem {
  field: string
  summary: string
}

/** A record, made by the user, that they asked the client some questions. BriefReady never sends the email, so this is the user's own note of when. */
export interface Ask {
  id: string
  /** When the app recorded it (ISO). Set automatically. */
  at: string
  /** The day the user sent the questions (YYYY-MM-DD). Chosen by the user, today by default. */
  sent_on: string
  /** The decisions whose questions were sent. */
  fields: string[]
}

/** A client's reply, kept with the brief: redacted like the request, dated, with the answers the user applied. */
export interface Reply {
  id: string
  /** When the app recorded it (ISO). Set automatically, never edited. */
  at: string
  /** The day the client wrote it (YYYY-MM-DD). Chosen by the user, today by default. Absent on older replies. */
  received_on?: string
  text: string
  answers: ReplyAnswer[]
  /** The client link these answers came through. Absent on a reply that was pasted. */
  link_id?: string
}

/** One question as a client link asks it. The id is the decision's, or the conflict's or vague word's. */
export interface LinkQuestion {
  id: string
  question: string
}

/** A page where the client answers a brief's questions without an account (a row of client_links). */
export interface ClientLink {
  id: string
  brief_id: string
  token: string
  topic: string
  questions: LinkQuestion[]
  created_at: string
  expires_at: string
  /** Set when it was turned off or replaced. */
  closed_at: string | null
  /** The client's answers by question id. Written once, never edited. */
  answers: Record<string, string> | null
  answered_at: string | null
  /** Set while the user has the answers put aside without applying them. */
  handled_at: string | null
}

/** An answer as one item sees it, with the reply it came from. */
export interface ItemAnswer extends ReplyAnswer {
  replyId: string
  /** When the app recorded the reply. */
  at: string
  /** The day the client wrote it (YYYY-MM-DD). */
  receivedOn: string
}

/** A decision that is still open, as sent to be matched against a reply. */
export interface OpenField {
  field: string
  label: 'unclear' | 'missing'
  ambiguity: string | null
  asked: string | null
}

export interface BriefItem {
  field: string
  field_label: string
  label: Label
  summary: string | null
  evidence: Evidence[]
  ambiguity: string | null
  question: string | null
  priority: Priority
  settled_at: string | null
  history: ProvenanceEvent[]
  /** Answers from client replies, newest last. Absent until a reply has been applied. */
  answers?: ItemAnswer[]
  /** The client's own relative-day words this item rests on ("day after tomorrow"), when it has no calendar date. */
  relative_dates?: string[]
}

/** Two things the client wrote that cannot both stand. Both are quotes from their text. */
export interface Contradiction {
  id: string
  source: 'rule' | 'model'
  /** Absent on briefs saved before risks were told apart from conflicts. */
  kind?: 'conflict' | 'risk'
  summary: string
  /** The two statements, in the order they appear. */
  evidence: Evidence[]
  fields: string[]
  question: string | null
}

export type VagueCategory = 'time' | 'date' | 'look' | 'ease' | 'cost' | 'scope' | 'quality' | 'hedge'

/** A word the client used that sounds like an answer but pins nothing down ("clean", "ASAP", "etc."). */
export interface VagueTerm {
  id: string
  term: string
  category: VagueCategory
  /** Every place the client wrote it, exactly as they wrote it. */
  spans: Evidence[]
  /** What to ask the client. Null when an open question already covers it. */
  question: string | null
  covered_by: string | null
  /** Set by the app, never by the analysis: the day it means was worked out from the message date, so nothing needs asking. */
  resolved?: boolean
}

export interface Completeness {
  settled: number
  total: number
}

export interface AnalyzeResponse {
  /** Set when this was not a live analysis: a stand-in for one that failed, or the demo's example brief. */
  prepared?: 'fallback' | 'example'
  project_type: string
  /** A name of five words at most. Absent on briefs saved before it existed. */
  topic?: string
  objective: string
  template_id: string
  template_name: string
  /** Absent on briefs saved before this existed. */
  contradictions?: Contradiction[]
  /** Absent on briefs saved before this existed. */
  vague_terms?: VagueTerm[]
  client_name: string | null
  items: BriefItem[]
  completeness: Completeness
}

export interface TemplateField {
  id: string
  label: string
  description: string
  default_priority: Priority
  question: string
}

export interface Template {
  id: string
  name: string
  description: string
  fields: TemplateField[]
}
