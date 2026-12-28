import type { AnalyzeResponse, Contradiction, VagueTerm } from '../types/brief'

export interface EmailDraft {
  subject: string
  body: string
}

const numbered = (questions: string[], from: number) => questions.map((q, n) => `${from + n}. ${q}`).join('\n')

/** Everything the email needs: the brief, and which conflicts the user has said are not conflicts. */
export type EmailSource = Omit<AnalyzeResponse, 'contradictions' | 'vague_terms'> & {
  contradictions?: (Contradiction & { dismissed?: boolean })[]
  /** Vague words the user has not dismissed carry a question; the ones an open question covers carry none. */
  vagueTerms?: (VagueTerm & { dismissed?: boolean })[]
}

export interface OpenQuestion {
  /** The decision's field, or the conflict or vague word it is about. */
  id: string
  question: string
  critical: boolean
}

/** Everything that still needs an answer, in the order it is asked. */
export function questionsOf(brief: EmailSource): OpenQuestion[] {
  const ask = (id: string, question: string | null, critical: boolean) => (question ? [{ id, question, critical }] : [])
  return [
    // A conflict holds up a quote more than anything else, so it is asked first.
    ...(brief.contradictions ?? []).filter((c) => !c.dismissed).flatMap((c) => ask(`conflict:${c.id}`, c.question, true)),
    ...brief.items.filter((i) => i.priority === 'critical').flatMap((i) => ask(i.field, i.question, true)),
    ...brief.items.filter((i) => i.priority !== 'critical').flatMap((i) => ask(i.field, i.question, false)),
    // Vague wording comes after the real gaps: it sharpens the brief rather than holding up the quote.
    ...(brief.vagueTerms ?? []).filter((v) => !v.dismissed).flatMap((v) => ask(`vague:${v.id}`, v.question, false)),
  ]
}

/** What the project is called when writing to the client. Briefs saved before there was a short name use the project type. */
export const topicOf = (brief: Pick<EmailSource, 'topic' | 'project_type'>) => (brief.topic || brief.project_type).trim().replace(/[.\s]+$/, '')

/** Build the clarification email: only the questions that still need an answer, and the client link if there is one. */
export function buildEmail(brief: EmailSource, link: string | null = null): EmailDraft | null {
  const questions = questionsOf(brief)
  if (!questions.length) return null
  const critical = questions.filter((q) => q.critical).map((q) => q.question)
  const rest = questions.filter((q) => !q.critical).map((q) => q.question)
  const topic = topicOf(brief)

  const lines = [
    brief.client_name ? `Hi ${brief.client_name},` : 'Hi,',
    '',
    `Thanks for getting in touch about your ${topic}.`,
    '',
  ]

  if (critical.length) {
    lines.push('Before I put a quote together, could you help me with a few things?', '', numbered(critical, 1))
  }
  if (rest.length) {
    if (critical.length) lines.push('')
    lines.push(
      critical.length ? 'It would also help to know:' : 'A few more details would help me get this right:',
      '',
      numbered(rest, critical.length + 1),
    )
  }
  if (link) lines.push('', 'You can reply to this email, or answer on this page (no account needed):', link)
  lines.push('', 'Thanks, and I look forward to hearing from you.', '', '[Your name]')

  return { subject: `Quick questions about your ${topic}`, body: lines.join('\n') }
}
