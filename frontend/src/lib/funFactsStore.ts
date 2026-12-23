import { cleanFacts } from './funFacts.ts'
import { supabase } from './supabase'

let cached: Promise<string[]> | null = null

/**
 * The active fun facts from the database. Never throws: with no database, no table yet, or no
 * facts, the answer is an empty list and the loading screen simply shows no fact. Fetched once per visit.
 */
export function fetchFunFacts(): Promise<string[]> {
  if (!supabase) return Promise.resolve([])
  cached ??= (async () => {
    const { data, error } = await supabase.from('fun_facts').select('fact')
    return error || !data ? [] : cleanFacts(data)
  })().then((facts) => {
    if (facts.length === 0) cached = null // try again next time, e.g. after the table was created
    return facts
  })
  return cached
}
