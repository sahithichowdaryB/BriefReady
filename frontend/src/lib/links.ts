import type { ClientLink, LinkQuestion } from '../types/brief'
import { supabase } from './supabase'

/** Set when supabase/client_links.sql has not been run: links are then not offered, and all else works. */
export class LinksNotSetUp extends Error {}

const MISSING = ['42P01', '42883', 'PGRST202', 'PGRST205']

function client() {
  if (!supabase) throw new LinksNotSetUp('Client links are not available.')
  return supabase
}

/** The database's own words go to the console; the user gets `message`. */
function check(error: { code?: string; message: string } | null, message: string): asserts error is null {
  if (!error) return
  console.error(message, error.message)
  if (error.code && MISSING.includes(error.code)) throw new LinksNotSetUp('Client links are not set up on this server yet.')
  throw new Error(message)
}

/** Every link of one brief, newest first. */
export async function listLinks(briefId: string): Promise<ClientLink[]> {
  const { data, error } = await client().from('client_links').select('*').eq('brief_id', briefId).order('created_at', { ascending: false })
  check(error, 'The client link could not be loaded just now.')
  return data as ClientLink[]
}

/** Make a link. Any earlier one that is still unanswered is turned off by the database. */
export async function createLink(briefId: string, topic: string, questions: LinkQuestion[]): Promise<void> {
  const { error } = await client().rpc('create_client_link', { p_brief: briefId, p_topic: topic, p_questions: questions })
  check(error, 'The link could not be made just now. Please try again.')
}

export async function closeLink(id: string): Promise<void> {
  const { error } = await client().from('client_links').update({ closed_at: new Date().toISOString() }).eq('id', id).select('id').single()
  check(error, 'The link could not be turned off just now. Please try again.')
}

/** Put answers aside without applying them, or (false) bring them back to be applied. */
export async function putAside(id: string, aside: boolean): Promise<void> {
  const { error } = await client().from('client_links').update({ handled_at: aside ? new Date().toISOString() : null }).eq('id', id).select('id').single()
  check(error, 'This could not be saved just now. Please try again.')
}

/** Links with answers that were not put aside, for the Saved briefs list. Empty if they cannot be read. */
export async function answeredLinks(): Promise<ClientLink[]> {
  const { data, error } = await client().from('client_links').select('*').not('answered_at', 'is', null).is('handled_at', null)
  if (error) console.warn('Could not read client links', error.message)
  return (data ?? []) as ClientLink[]
}

// --- the client's side: no account, only the token ---------------------------------------------------------

export type OpenedLink =
  | { state: 'open'; topic: string; questions: LinkQuestion[]; expires_at: string }
  | { state: 'answered' | 'closed' | 'expired' | 'unknown' }

const UNREACHABLE = 'This page cannot reach its server just now. Check your connection and try again.'

export async function openLink(token: string): Promise<OpenedLink> {
  const { data, error } = await client().rpc('client_link', { p_token: token })
  check(error, UNREACHABLE)
  return data as OpenedLink
}

export async function sendAnswers(token: string, answers: Record<string, string>): Promise<'saved' | 'invalid' | 'answered' | 'closed' | 'expired' | 'unknown'> {
  const { data, error } = await client().rpc('answer_client_link', { p_token: token, p_answers: answers })
  check(error, 'Your answers could not be sent just now. They are still here: please try again.')
  return (data as { state: 'saved' }).state
}
