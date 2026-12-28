import type { BriefExport, ExportItem } from './export.ts'
import { DISCLAIMER } from './export.ts'
import { parse, placeholdersIn, TemplateError } from './mustache.ts'

// The imports carry their .ts extension so this file runs under plain Node too (see tests/).

/** One requirement, as a PDF layout sees it. */
export interface PdfItem {
  label: string
  statusWord: string
  /** For a confirmed item: its summary, or else the client's words. */
  what: string
  summary: string
  quotes: string[]
  /** What the client said later, in replies the user applied. */
  answers: { on: string; quote: string }[]
  unsettled: string
  question: string
  addedByYou: boolean
  /** Reworded by the user (and not simply added by them). */
  editedByYou: boolean
}

/** A conflict, as a PDF layout sees it. */
export interface PdfConflict {
  kindLabel: string
  summary: string
  quoteA: string
  quoteB: string
  question: string
}

/** A vague word, as a PDF layout sees it. */
export interface PdfVague {
  term: string
  kind: string
  /** The client's words where it appears, joined with commas. */
  where: string
  question: string
  /** The decision whose question already asks about it (empty if none). */
  coveredBy: string
}

/** A request made after the brief was agreed, as a PDF layout sees it. */
export interface PdfExtra {
  on: string
  kindLabel: string
  summary: string
  /** The agreed decision it alters (empty if none). */
  alters: string
  quotes: string[]
}

/** Everything a PDF layout can put on the page. Text is HTML-escaped when it is filled in. */
export interface PdfData {
  title: string
  objective: string
  date: string
  checklist: string
  settled: number
  total: number
  percent: number
  author: string
  disclaimer: string
  sourceText: string
  contradictions: PdfConflict[]
  vagueTerms: PdfVague[]
  extras: PdfExtra[]
  confirmed: PdfItem[]
  needed: PdfItem[]
  helpful: PdfItem[]
  notAsked: PdfItem[]
  hasContradictions: boolean
  hasVague: boolean
  hasExtras: boolean
  hasNeeded: boolean
  hasHelpful: boolean
  hasNotAsked: boolean
  hasOpen: boolean
}

const STATUS_WORD = { confirmed: 'Confirmed', unclear: 'Unclear', missing: 'Missing' } as const

function toPdfItem(item: ExportItem): PdfItem {
  return {
    label: item.label,
    statusWord: STATUS_WORD[item.status],
    what: item.summary ?? (item.status === 'confirmed' ? (item.quotes[0] ?? 'Confirmed') : ''),
    summary: item.summary ?? '',
    quotes: item.quotes,
    answers: item.answers,
    unsettled: item.unsettled ?? '',
    question: item.question ?? '',
    addedByYou: item.addedByYou,
    editedByYou: item.edited && !item.addedByYou,
  }
}

/** The values a layout is filled with. `author` is the signed-in user's name, if there is one. */
export function buildPdfData(doc: BriefExport, author: string | null): PdfData {
  const needed = doc.needed.map(toPdfItem)
  const helpful = doc.helpful.map(toPdfItem)
  const notAsked = doc.notAsked.map(toPdfItem)
  return {
    title: doc.title,
    objective: doc.objective,
    date: doc.date,
    checklist: doc.checklist,
    settled: doc.settled,
    total: doc.total,
    percent: doc.total ? Math.round((doc.settled / doc.total) * 100) : 0,
    author: author?.trim() ?? '',
    disclaimer: DISCLAIMER,
    sourceText: doc.sourceText ?? '',
    contradictions: doc.conflicts.map((c) => ({
      kindLabel: c.kind,
      summary: c.summary,
      quoteA: c.quotes[0] ?? '',
      quoteB: c.quotes[1] ?? '',
      question: c.question ?? '',
    })),
    vagueTerms: doc.vague.map((v) => ({
      term: v.term,
      kind: v.kind,
      where: v.quotes.map((q) => `“${q}”`).join(', '),
      question: v.question ?? '',
      coveredBy: v.coveredBy ?? '',
    })),
    extras: doc.extras.map((x) => ({ on: x.on, kindLabel: x.kind, summary: x.summary, alters: x.alters ?? '', quotes: x.quotes })),
    confirmed: doc.confirmed.map(toPdfItem),
    needed,
    helpful,
    notAsked,
    hasContradictions: doc.conflicts.length > 0,
    hasVague: doc.vague.length > 0,
    hasExtras: doc.extras.length > 0,
    hasNeeded: needed.length > 0,
    hasHelpful: helpful.length > 0,
    hasNotAsked: notAsked.length > 0,
    hasOpen: needed.length + helpful.length + notAsked.length > 0,
  }
}

/** The placeholders, for the editor's reference list. */
export const PLACEHOLDER_DOCS: { name: string; what: string; group: 'brief' | 'list' | 'item' }[] = [
  { name: 'title', what: 'The project, as a title', group: 'brief' },
  { name: 'objective', what: "The client's goal in one sentence", group: 'brief' },
  { name: 'date', what: 'Today, for example 20 December 2026', group: 'brief' },
  { name: 'checklist', what: 'Which checklist was used, for example "the Web application checklist"', group: 'brief' },
  { name: 'settled', what: 'How many decisions are settled', group: 'brief' },
  { name: 'total', what: 'How many decisions there are', group: 'brief' },
  { name: 'percent', what: 'Settled as a percentage, 0 to 100', group: 'brief' },
  { name: 'author', what: 'Your name (empty if you are not signed in)', group: 'brief' },
  { name: 'disclaimer', what: 'The "not a contract, not legal advice" note', group: 'brief' },
  { name: 'sourceText', what: "The client's request, when you tick \"Include the client's request\" (empty otherwise)", group: 'brief' },
  { name: 'contradictions', what: 'List: statements of the client\'s that conflict. Use {{#contradictions}} … {{/contradictions}}', group: 'list' },
  { name: 'hasContradictions', what: 'True when there are conflicts to show', group: 'list' },
  { name: 'vagueTerms', what: 'List: vague words in the request. Use {{#vagueTerms}} … {{/vagueTerms}}', group: 'list' },
  { name: 'hasVague', what: 'True when there are vague words to show', group: 'list' },
  { name: 'extras', what: 'List: what the client asked for after the brief was agreed, from the checks you kept. Use {{#extras}} … {{/extras}}', group: 'list' },
  { name: 'hasExtras', what: 'True when there are later requests to show', group: 'list' },
  { name: 'confirmed', what: 'List: the Confirmed items. Use {{#confirmed}} … {{/confirmed}}', group: 'list' },
  { name: 'needed', what: 'List: open items to settle before quoting', group: 'list' },
  { name: 'helpful', what: 'List: open items that are helpful to know', group: 'list' },
  { name: 'notAsked', what: "List: open items you chose not to ask about", group: 'list' },
  { name: 'hasNeeded', what: 'True when "needed" has items (also hasHelpful, hasNotAsked)', group: 'list' },
  { name: 'hasHelpful', what: 'True when "helpful" has items', group: 'list' },
  { name: 'hasNotAsked', what: 'True when "notAsked" has items', group: 'list' },
  { name: 'hasOpen', what: 'True when anything is still open', group: 'list' },
  { name: 'label', what: 'The decision, for example "Budget range"', group: 'item' },
  { name: 'statusWord', what: 'Confirmed, Unclear or Missing', group: 'item' },
  { name: 'what', what: 'The summary (for a confirmed item: or else the client\'s words)', group: 'item' },
  { name: 'summary', what: 'The summary on its own (may be empty)', group: 'item' },
  { name: 'quotes', what: "List: the client's own words. Use {{#quotes}}{{.}}{{/quotes}}", group: 'item' },
  { name: 'answers', what: "List: what the client said later, in replies. Use {{#answers}}{{on}} {{quote}}{{/answers}}", group: 'item' },
  { name: 'on', what: 'Inside an answer or a later request: the date the client wrote it', group: 'item' },
  { name: 'quote', what: "Inside an answer: the client's words", group: 'item' },
  { name: 'unsettled', what: 'What the client left open (open items)', group: 'item' },
  { name: 'question', what: 'The question to ask the client', group: 'item' },
  { name: 'term', what: 'Inside a vague word: the word, for example "clean"', group: 'item' },
  { name: 'kind', what: 'Inside a vague word: what it is about, for example "The look"', group: 'item' },
  { name: 'where', what: "Inside a vague word: the client's words where it appears", group: 'item' },
  { name: 'coveredBy', what: 'Inside a vague word: the decision whose question already asks about it', group: 'item' },
  { name: 'kindLabel', what: 'Inside a conflict: "Conflict" or "Risk". Inside a later request: "Beyond the agreement" or "Changes something agreed"', group: 'item' },
  { name: 'alters', what: 'Inside a later request: the agreed decision it changes (empty if none)', group: 'item' },
  { name: 'quoteA', what: 'Inside a conflict: the first statement, as the client wrote it', group: 'item' },
  { name: 'quoteB', what: 'Inside a conflict: the statement it conflicts with', group: 'item' },
  { name: 'addedByYou', what: 'True if you confirmed it with no quote from the client', group: 'item' },
  { name: 'editedByYou', what: 'True if you reworded or re-labelled it', group: 'item' },
]

const KNOWN = new Set(PLACEHOLDER_DOCS.map((p) => p.name))

export interface LayoutCheck {
  /** A reason the layout cannot be used at all, in plain words. */
  error: string | null
  /** Placeholders that are not in the list above (they would print nothing). */
  unknown: string[]
}

/** Check a layout's placeholders without filling it in. */
export function checkLayout(html: string): LayoutCheck {
  try {
    parse(html)
    const unknown = placeholdersIn(html).filter((name) => !KNOWN.has(name.split('.')[0]))
    return { error: null, unknown }
  } catch (e) {
    if (e instanceof TemplateError) return { error: e.message, unknown: [] }
    throw e
  }
}
