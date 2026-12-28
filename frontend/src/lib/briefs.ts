import type { AnalyzeResponse, Ask, Reply } from '../types/brief'
import type { Edits } from './edits'
import { todayDay } from './replies.ts'
import { preparedResult, SEED } from './samples.ts'
import { distinctTitle, distinctTitles } from './titles.ts'
import { summarise, type BriefStatus, type Progress } from './status.ts'
import { answeredOn, waitingAnswers } from './clientLink.ts'
import { answeredLinks } from './links'
import { supabase } from './supabase'

export interface SavedBriefSummary {
  id: string
  title: string
  created_at: string
  updated_at: string
  /** Null only if the saved analysis could not be read. */
  progress: Progress | null
  status: BriefStatus | null
}

export interface SavedBrief {
  id: string
  title: string
  updated_at: string
  source_text: string
  analysis: AnalyzeResponse
  edits: Edits
  replies: Reply[]
  asked: Ask[]
}

/** What is kept with a brief on top of the analysis itself. */
export interface Kept {
  edits: Edits
  replies: Reply[]
  asked: Ask[]
}

/** Whether the saved copy already holds replies / recorded asks (so removing the last one can be saved). */
export interface Had {
  replies: boolean
  asked: boolean
}

// The replies and asked columns come from one-time migrations, so each is only written once there is
// something to write (or something to clear): saving works before the migrations have been run.
const optional = (kept: Kept, had: Had, omit: NotStored[] = []) => ({
  ...(!omit.includes('replies') && (kept.replies.length || had.replies) ? { replies: kept.replies } : {}),
  ...(!omit.includes('asked') && (kept.asked.length || had.asked) ? { asked: kept.asked } : {}),
})

/** Parts of a brief that a save could not keep, because the database update for them has not been run. */
export type NotStored = 'replies' | 'asked'

export interface SaveResult {
  id: string
  title: string
  /** Empty when everything was stored. */
  notStored: NotStored[]
}

const isMissingColumn = (error: { message: string }, column: NotStored) =>
  new RegExp(`'${column}' column|column "${column}"`, 'i').test(error.message)

/**
 * Runs a save. If the database has no column for the replies or the recorded asks (their one-time
 * migrations have not been run), the brief itself is still saved, without that part, and the result says
 * what was left out. One missing optional column never costs you the whole brief.
 */
async function saveWithFallback<T>(
  go: (omit: NotStored[]) => PromiseLike<{ data: T | null; error: { message: string } | null }>,
): Promise<{ data: T; notStored: NotStored[] }> {
  const omit: NotStored[] = []
  for (;;) {
    const { data, error } = await go(omit)
    if (!error) return { data: data as T, notStored: omit }
    const missing = (['replies', 'asked'] as const).find((c) => !omit.includes(c) && isMissingColumn(error, c))
    if (!missing) fail(error, 'Your brief could not be saved just now. Please try again.')
    omit.push(missing as NotStored)
  }
}

function client() {
  if (!supabase) throw new Error('Saving is not available.')
  return supabase
}

/** The database's own words go to the console; the user gets `message`. */
function fail(error: { message: string } | null, message: string): asserts error is null {
  if (error) {
    console.error(message, error.message)
    throw new Error(message)
  }
}

export function titleFor(brief: AnalyzeResponse): string {
  const type = (brief.topic || brief.project_type).trim() || 'Untitled brief'
  const title = (type.charAt(0).toUpperCase() + type.slice(1)).slice(0, 180)
  return brief.prepared === 'fallback' ? `${title} (sample)` : title
}

/** Save a new brief. `sourceText` is the REDACTED request: the original never leaves the browser. */
export async function saveBrief(brief: AnalyzeResponse, sourceText: string, kept: Kept): Promise<SaveResult> {
  // Two briefs with one name cannot be told apart in the list, so a repeat is numbered.
  const { data: existing } = await client().from('briefs').select('title')
  const title = distinctTitle(titleFor(brief), (existing ?? []).map((row) => row.title as string))
  const { data, notStored } = await saveWithFallback<{ id: string }>((omit) =>
    client()
      .from('briefs')
      .insert({ title, source_text: sourceText, analysis: brief, edits: kept.edits, ...optional(kept, { replies: false, asked: false }, omit) })
      .select('id')
      .single(),
  )
  return { id: data.id, title, notStored }
}

export async function updateBrief(id: string, kept: Kept, had: Had): Promise<{ notStored: NotStored[] }> {
  // .single() fails when no row matched, so a brief that is not yours cannot look saved.
  const { notStored } = await saveWithFallback((omit) =>
    client()
      .from('briefs')
      .update({ edits: kept.edits, ...optional(kept, had, omit), updated_at: new Date().toISOString() })
      .eq('id', id)
      .select('id')
      .single(),
  )
  return { notStored }
}

let seeding: Promise<void> = Promise.resolve()
let seededFor: string | null = null

/** Two days ago, as YYYY-MM-DD: when the seeded brief's questions were "sent". */
const twoDaysAgo = () => new Date(Date.parse(`${todayDay()}T12:00:00Z`) - 2 * 86_400_000).toISOString().slice(0, 10)

/**
 * Give a new demo workspace one finished brief, once, so Saved briefs is not empty. The mark is kept
 * on the demo user, so a visitor who deletes it does not get it back. Never fails: the demo works without it.
 */
export function seedWorkspace(user: { id: string; is_anonymous?: boolean; user_metadata?: Record<string, unknown> }): void {
  if (!user.is_anonymous || user.user_metadata?.seeded || seededFor === user.id) return
  seededFor = user.id
  seeding = (async () => {
    const analysis: AnalyzeResponse = { ...preparedResult('seed'), prepared: 'example' }
    const open = analysis.items.filter((i) => i.question).map((i) => i.field)
    const at = new Date().toISOString()
    await saveBrief(analysis, SEED.text, { edits: {}, replies: [], asked: [{ id: 'seed', at, sent_on: twoDaysAgo(), fields: open }] })
    await client().auth.updateUser({ data: { seeded: true } })
  })().catch((e) => console.warn('Could not add the example brief', e))
}

export async function listBriefs(): Promise<SavedBriefSummary[]> {
  await seeding // so a quick visitor does not find the list empty
  const [{ data, error }, links] = await Promise.all([
    client()
      .from('briefs')
      // Every column: the status of each brief is worked out from what is kept with it, and this also
      // works before the replies and asked columns exist.
      .select('*')
      .order('updated_at', { ascending: false }),
    answeredLinks(),
  ])
  fail(error, 'Your saved briefs could not be loaded just now. Please try again.')
  const titles = distinctTitles(data.map((row) => ({ title: row.title as string, created_at: row.created_at as string })))
  return data.map((row, n): SavedBriefSummary => {
    const base = { id: row.id, title: titles[n], created_at: row.created_at, updated_at: row.updated_at }
    const analysis = row.analysis as AnalyzeResponse | null
    if (!analysis || !Array.isArray(analysis.items)) return { ...base, progress: null, status: null }
    const replies = Array.isArray(row.replies) ? (row.replies as Reply[]) : []
    const waiting = waitingAnswers(links.filter((l) => l.brief_id === row.id), replies).at(-1)
    const { progress, status } = summarise(
      analysis,
      (row.edits ?? {}) as Edits,
      replies,
      Array.isArray(row.asked) ? (row.asked as Ask[]) : [],
      waiting ? answeredOn(waiting) : null,
    )
    return { ...base, progress, status }
  })
}

export async function loadBrief(id: string): Promise<SavedBrief> {
  const { data, error } = await client()
    .from('briefs')
    .select('*') // every column, so a brief opens even before the replies column exists
    .eq('id', id)
    .single()
  if (error?.code === 'PGRST116') throw new Error('That brief could not be found. It may have been deleted, or it belongs to another account.')
  fail(error, 'This brief could not be opened just now. Please try again.')
  const analysis = data.analysis as AnalyzeResponse | null
  if (!analysis || !Array.isArray(analysis.items)) throw new Error('This saved brief is in an unknown format.')
  const replies = Array.isArray(data.replies) ? (data.replies as Reply[]) : []
  const asked = Array.isArray(data.asked) ? (data.asked as Ask[]) : []
  return { id: data.id, title: data.title, updated_at: data.updated_at, source_text: data.source_text, analysis, edits: (data.edits ?? {}) as Edits, replies, asked }
}

export async function deleteBrief(id: string): Promise<void> {
  const { error } = await client().from('briefs').delete().eq('id', id)
  fail(error, 'This brief could not be deleted just now. Please try again.')
}

/** Deletes the account and, with it, every saved brief. */
export async function deleteMyData(): Promise<void> {
  const db = client()
  const { error } = await db.rpc('delete_my_account')
  fail(error, 'Your data could not be deleted just now. Please try again.')
  await db.auth.signOut({ scope: 'local' })
}
