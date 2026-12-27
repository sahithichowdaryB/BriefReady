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

/** Build the clarification email: only the questions that still need an answer. */
export function buildEmail(brief: EmailSource): EmailDraft | null {
  const conflicts = (brief.contradictions ?? []).filter((c) => !c.dismissed && c.question).map((c) => c.question as string)
  const open = brief.items.filter((i) => i.question)
  const vague = (brief.vagueTerms ?? []).filter((v) => !v.dismissed && v.question).map((v) => v.question as string)
  if (!open.length && !conflicts.length && !vague.length) return null

  // A conflict holds up a quote more than anything else, so it is asked first.
  const critical = [...conflicts, ...open.filter((i) => i.priority === 'critical').map((i) => i.question as string)]
  // Vague wording comes after the real gaps: it sharpens the brief rather than holding up the quote.
  const rest = [...open.filter((i) => i.priority !== 'critical').map((i) => i.question as string), ...vague]
  // The short name; briefs saved before there was one use the project type.
  const topic = (brief.topic || brief.project_type).trim().replace(/[.\s]+$/, '')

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
  lines.push('', 'Thanks, and I look forward to hearing from you.', '', '[Your name]')

  return { subject: `Quick questions about your ${topic}`, body: lines.join('\n') }
}
