import type { ClientLink, LinkQuestion, Reply } from '../types/brief'
import { questionsOf, type EmailSource } from './email.ts'
import { redact } from './redact.ts'
import { todayDay } from './replies.ts'

// Only types and small helpers are imported, so this file runs under plain Node as well (see tests/).

/** Longest answer the client's page accepts to one question, and the most questions one link holds. */
export const MAX_ANSWER = 1000
const MAX_QUESTIONS = 40

export type LinkState = 'open' | 'answered' | 'expired' | 'closed'

const oneLine = (text: string) => text.replace(/\s+/g, ' ').trim()

/** What a link would ask: the same questions as the email, in the same order. */
export const linkQuestions = (brief: EmailSource): LinkQuestion[] =>
  questionsOf(brief)
    .slice(0, MAX_QUESTIONS)
    .map((q) => ({ id: q.id, question: oneLine(q.question).slice(0, 600) }))

export const sameQuestions = (a: LinkQuestion[], b: LinkQuestion[]) =>
  a.length === b.length && a.every((q, n) => q.id === b[n].id && q.question === b[n].question)

/** The token sits after the #, which browsers never send to a server, so it stays out of server logs. */
export const linkUrl = (origin: string, token: string) => `${origin}/answer#${token}`

/** The same page, offering made-up answers: how the demo opens it. Never the address that is copied or emailed. */
export const sampleLinkUrl = (origin: string, token: string) => `${origin}/answer?sample#${token}`

/** The token in an address's #part, or null when it cannot be one. */
export const tokenFrom = (hash: string): string | null => /^#([0-9a-f]{64})$/i.exec(hash)?.[1].toLowerCase() ?? null

export function stateOf(link: ClientLink, now: Date = new Date()): LinkState {
  if (link.answered_at) return 'answered'
  if (link.closed_at) return 'closed'
  return Date.parse(link.expires_at) <= now.getTime() ? 'expired' : 'open'
}

/** Answers nobody has applied or put aside yet, oldest first. Removing an applied reply makes its answers wait again. */
export const waitingAnswers = (links: ClientLink[], replies: Reply[]): ClientLink[] =>
  links
    .filter((l) => l.answered_at && !l.handled_at && !replies.some((r) => r.link_id === l.id))
    .sort((a, b) => a.answered_at!.localeCompare(b.answered_at!))

/** Answers the user put aside without applying them, newest first. They can still be read and used. */
export const asideAnswers = (links: ClientLink[], replies: Reply[]): ClientLink[] =>
  links
    .filter((l) => l.answered_at && l.handled_at && !replies.some((r) => r.link_id === l.id))
    .sort((a, b) => b.answered_at!.localeCompare(a.answered_at!))

/** The day the client answered, in the user's own time zone. */
export const answeredOn = (link: ClientLink) => todayDay(new Date(link.answered_at!))

/** Each question with the client's answer, or null where they left it blank. */
export const answersOf = (link: ClientLink): { question: string; answer: string | null }[] =>
  link.questions.map((q) => ({ question: q.question, answer: link.answers?.[q.id]?.trim() || null }))

/**
 * The answers as one reply, the way a pasted email would read. `ours` lists the lines that are our own
 * questions, so the server never takes a quote from them.
 */
export function replyTextOf(link: ClientLink): { text: string; ours: string[] } {
  const ours: string[] = []
  const blocks = answersOf(link).flatMap(({ question, answer }) => {
    if (!answer) return []
    // Redacted again here: the client's page already did, but the database takes what it is sent.
    const line = `You asked: ${redact(question).text}`
    ours.push(line)
    return [`${line}\n${redact(answer).text}`]
  })
  return { text: blocks.join('\n\n'), ours }
}

const MARK = '[LINK]'

/** Rewording an email goes through a model, which must neither see the private link nor garble it. */
export const hideLink = (text: string, url: string | null) => (url ? text.replaceAll(url, MARK) : text)

export function showLink(text: string, url: string | null, had: boolean): string {
  if (!url || !had) return text
  return text.includes(MARK) ? text.replaceAll(MARK, url) : `${text.trimEnd()}\n\nYou can answer here: ${url}`
}
