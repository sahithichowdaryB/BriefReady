import type { AnalyzeResponse, BriefItem, VagueTerm } from '../types/brief'
import { sentOnKey, type Edits } from './edits.ts'
import { isDay, todayDay } from './replies.ts'

/**
 * Working out which day a client's relative words point to ("the day after tomorrow", "by Friday"),
 * from the day the message was sent. It is only ever a suggestion for the freelancer to check with the
 * client: nothing here is stored as the answer, and anything that could mean two days says so.
 */
export interface DateSuggestion {
  /** The day, days or period, in words ("Thursday 24 December 2026"). */
  text: string
  /** One definite day. False when the words could mean more than one (a week, "next Friday"). */
  exact: boolean
}

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
const NUMBERS: Record<string, number> = {
  a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12,
}

/** Midday, local, so adding days can never slip across a day boundary. */
function parseDay(day: string): Date {
  const [y, m, d] = day.split('-').map(Number)
  return new Date(y, m - 1, d, 12)
}

const addDays = (date: Date, n: number): Date => {
  const out = new Date(date)
  out.setDate(out.getDate() + n)
  return out
}

/** Days since Monday (Monday is 0), because a week here runs Monday to Sunday. */
const sinceMonday = (date: Date) => (date.getDay() + 6) % 7

const full = (d: Date) => `${WEEKDAYS[d.getDay()]} ${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`
/** A day as words, for example "Thursday 24 December 2026". Anything that is not a real day comes back as it was given. */
export const longDay = (day: string): string => (isDay(day) ? full(parseDay(day)) : day)
const one = (d: Date): DateSuggestion => ({ text: full(d), exact: true })
const span = (a: Date, b: Date): DateSuggestion => ({ text: `${full(a)} to ${full(b)}`, exact: false })

/** The day the request was analysed, taken as the day the message arrived, unless the user says otherwise. */
export function analysedDay(brief: Pick<AnalyzeResponse, 'items'>): string {
  const first = brief.items.flatMap((i) => i.history.filter((e) => e.kind === 'found').map((e) => e.at)).sort()[0]
  return first ? todayDay(new Date(first)) : todayDay()
}

/**
 * The day (or days) the client's words mean, if the message was sent on `sentOn` (YYYY-MM-DD).
 * Null when nothing definite can be said ("in a few days") or the words are not a relative day.
 */
export function suggestDate(quote: string, sentOn: string): DateSuggestion | null {
  if (!isDay(sentOn)) return null
  const q = quote.toLowerCase().replace(/\s+/g, ' ').trim()
  const base = parseDay(sentOn)

  if (/\bday after tomorrow\b/.test(q)) return one(addDays(base, 2))
  if (/\btomorrow\b/.test(q)) return one(addDays(base, 1))

  const within = /\b(?:in|within) (an?|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|\d+) (day|week)s?\b/.exec(q)
  if (within) {
    const n = NUMBERS[within[1]] ?? Number(within[1])
    return one(addDays(base, within[2] === 'week' ? n * 7 : n))
  }
  if (/\bin (?:a few|a couple)/.test(q)) return null

  const endOf = /\bend of (?:(the|this|next) )?(week|month|year)\b/.exec(q)
  if (endOf) {
    const later = endOf[1] === 'next'
    if (endOf[2] === 'year') return one(new Date(base.getFullYear() + (later ? 1 : 0), 11, 31, 12))
    if (endOf[2] === 'month') return one(new Date(base.getFullYear(), base.getMonth() + (later ? 2 : 1), 0, 12))
    const ref = later ? addDays(base, 7) : base
    const friday = addDays(ref, 4 - sinceMonday(ref))
    return { text: `${full(friday < base ? base : friday)} (end of the working week)`, exact: false }
  }

  const weekend = /\b(this|next) weekend\b/.exec(q)
  if (weekend) {
    const idx = sinceMonday(base)
    const saturday = addDays(base, 5 - idx + (weekend[1] === 'next' ? 7 : 0))
    return span(saturday, addDays(saturday, 1))
  }

  const week = /\b(this|next) week\b/.exec(q)
  if (week) {
    const monday = addDays(base, -sinceMonday(base) + (week[1] === 'next' ? 7 : 0))
    return span(monday, addDays(monday, 6))
  }
  if (/\bnext month\b/.test(q)) {
    const d = new Date(base.getFullYear(), base.getMonth() + 1, 1, 12)
    return { text: `${MONTHS[d.getMonth()]} ${d.getFullYear()}`, exact: false }
  }
  if (/\bnext year\b/.test(q)) return { text: String(base.getFullYear() + 1), exact: false }

  const named = /\b(?:(next|this) )?(sunday|monday|tuesday|wednesday|thursday|friday|saturday)\b/.exec(q)
  if (named) {
    const target = WEEKDAYS.findIndex((w) => w.toLowerCase() === named[2])
    const coming = addDays(base, (target - base.getDay() + 7) % 7) // today counts
    if (named[1] !== 'next') return one(coming)
    // "next Friday" is read two ways: the coming one, or the one in the week after this.
    const inNextWeek = addDays(addDays(base, 7 - sinceMonday(base)), (target + 6) % 7)
    return coming.getTime() === inNextWeek.getTime()
      ? one(coming)
      : { text: `${full(coming)} or ${full(inNextWeek)}`, exact: false }
  }
  return null
}

/** The day the message was sent: the one the user chose, or else the day the request was analysed. */
export function sentOnOf(brief: Pick<AnalyzeResponse, 'items'>, edits: Edits): string {
  const chosen = edits[sentOnKey]?.day
  return isDay(chosen) ? chosen : analysedDay(brief)
}

/**
 * The summary with the day written in, right after the client's words where it can be, and the day it was
 * counted from, so nobody has to guess: "Live the day after tomorrow, which is Thursday 24 December 2026
 * (counted from the message date, Tuesday 22 December 2026), because we open that day."
 */
export function describeDate(summary: string | null, phrase: string, date: string, from: string): string {
  const counted = `counted from the message date, ${from}`
  const base = (summary ?? '').trim()
  if (!base) return `“${phrase}” is ${date} (${counted}).`
  const at = base.toLowerCase().indexOf(phrase.toLowerCase())
  if (at < 0) return `${base.replace(/[.\s]+$/, '')} (“${phrase}” is ${date}, ${counted}).`
  const end = at + phrase.length
  const before = base.slice(0, end)
  const after = base.slice(end)
  if (after.trim() === '') return `${before}, which is ${date} (${counted}).`
  if (after.startsWith(',') || after.startsWith('.')) return `${before}, which is ${date} (${counted})${after}`
  return `${before} (${date}, ${counted})${after}`
}

const resolvesToOneDay = (quote: string, sentOn: string) => suggestDate(quote, sentOn)?.exact === true

/**
 * Where the message date makes a relative day certain, treat it as the fact it is: "the day after
 * tomorrow", sent on Tuesday 22 December, is Thursday 24 December. A deadline that was held back only
 * because it was relative becomes confirmed again, with the date in its summary, and a vague-wording flag
 * for such a day stops asking the client. Anything that could still mean more than one day (a week, "next
 * Friday") is left asking. Because it depends on the message date, correcting that date changes all of it.
 */
export function applyDates(brief: AnalyzeResponse, sentOn: string): AnalyzeResponse {
  if (!isDay(sentOn)) return brief

  const items = brief.items.map((item): BriefItem => {
    const words = item.relative_dates ?? []
    if (words.length === 0 || item.label !== 'unclear') return item
    if (!words.every((w) => resolvesToOneDay(w, sentOn))) return item
    let summary = item.summary
    for (const w of words) summary = describeDate(summary, w, suggestDate(w, sentOn)!.text, longDay(sentOn))
    return { ...item, label: 'confirmed', summary, ambiguity: null, question: null }
  })

  const vague_terms = (brief.vague_terms ?? []).map((term): VagueTerm => {
    if (term.category !== 'date' || term.spans.length === 0) return term
    if (!term.spans.every((s) => resolvesToOneDay(s.quote, sentOn))) return term
    return { ...term, question: null, covered_by: null, resolved: true }
  })

  return { ...brief, items, vague_terms }
}
