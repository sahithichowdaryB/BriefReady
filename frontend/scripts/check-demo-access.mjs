// Checks, against a real Supabase project, that two demo visitors cannot see or change each other's work
// and that email sign-up is closed. It creates two anonymous users, and removes them again at the end.
//
//   cd frontend
//   node --env-file=../.env scripts/check-demo-access.mjs
//
// Only the public URL and publishable key are used.
import { createClient } from '@supabase/supabase-js'

const url = process.env.SUPABASE_URL
const key = process.env.SUPABASE_PUBLISHABLE_KEY
if (!url || !key) throw new Error('Set SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY.')

let failures = 0
const check = (ok, what, detail = '') => {
  if (!ok) failures++
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${what}${!ok && detail ? `  (${detail})` : ''}`)
}
const newClient = () => createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } })

async function visitor(name) {
  const db = newClient()
  const { data, error } = await db.auth.signInAnonymously()
  if (error) throw new Error(`Anonymous sign-in failed for ${name}: ${error.message}`)
  return { db, id: data.user.id, name }
}

const a = await visitor('A')
let b
try {
  b = await visitor('B')
  check(a.id !== b.id, 'two demo sessions are two different users')

  // Columns the app writes: missing ones mean a migration has not been run.
  for (const column of ['replies', 'asked']) {
    const { error } = await a.db.from('briefs').select(column).limit(1)
    check(!error, `briefs.${column} exists`, error?.message)
  }

  const brief = { title: 'RLS check', source_text: 'check', analysis: { items: [] } }
  const mine = await a.db.from('briefs').insert(brief).select('id').single()
  check(!mine.error, 'A can save a brief', mine.error?.message)
  const id = mine.data?.id

  const read = await b.db.from('briefs').select('id')
  check(!read.error && read.data.length === 0, "B cannot see A's briefs", JSON.stringify(read.data ?? read.error))
  const update = await b.db.from('briefs').update({ title: 'taken' }).eq('id', id).select('id')
  check(!update.data?.length, "B cannot change A's brief")
  const remove = await b.db.from('briefs').delete().eq('id', id).select('id')
  check(!remove.data?.length, "B cannot delete A's brief")
  const forged = await b.db.from('briefs').insert({ ...brief, user_id: a.id }).select('id')
  check(!!forged.error, 'B cannot save a brief in A’s name')
  const still = await a.db.from('briefs').select('title').eq('id', id).single()
  check(still.data?.title === 'RLS check', "A's brief is unchanged")

  // The client link: what a client with no account can and cannot do.
  const guest = newClient()
  const ask = (who, questions = [{ id: 'budget', question: 'What is your budget?' }]) =>
    who.db.rpc('create_client_link', { p_brief: id, p_topic: 'website', p_questions: questions })
  const link = await ask(a)
  check(!link.error, 'A can make a client link (supabase/client_links.sql has been run)', link.error?.message)
  if (!link.error) {
    const token = link.data.token
    check(!!(await ask(b)).error, "B cannot make a link for A's brief")
    const peek = await b.db.from('client_links').select('id')
    check(!peek.error && peek.data.length === 0, "B cannot see A's links")
    check(!(await guest.from('client_links').select('id')).data?.length, 'a signed-out caller cannot list links')
    const forge = await a.db.from('client_links').update({ answers: { budget: 'forged' } }).eq('id', link.data.id)
    check(!!forge.error, "nobody can write an answer in the client's name")
    const opened = await guest.rpc('client_link', { p_token: token })
    check(opened.data?.state === 'open' && !('brief_id' in opened.data), 'the client can read the questions, and only those', opened.error?.message)
    const wrong = await guest.rpc('client_link', { p_token: 'f'.repeat(64) })
    check(wrong.data?.state === 'unknown', 'a wrong link shows nothing')
    const sent = await guest.rpc('answer_client_link', { p_token: token, p_answers: { budget: 'About 900 euros' } })
    check(sent.data?.state === 'saved', 'the client can answer', sent.error?.message)
    const again = await guest.rpc('answer_client_link', { p_token: token, p_answers: { budget: 'Changed' } })
    check(again.data?.state === 'answered', 'a link takes answers once')
    const got = await a.db.from('client_links').select('answers').eq('id', link.data.id).single()
    check(got.data?.answers?.budget === 'About 900 euros', 'A receives the answers', got.error?.message)
  }

  for (const who of [a, b]) await who.db.rpc('ensure_my_templates')
  const owned = await a.db.from('templates').select('id, user_id')
  check(!owned.error && owned.data.length > 0 && owned.data.every((t) => t.user_id === a.id), 'A sees only their own templates', owned.error?.message)
  const theirs = await b.db.from('templates').update({ name: 'taken' }).eq('user_id', a.id).select('id')
  check(!theirs.data?.length, "B cannot change A's templates")

  const signedOut = await newClient().from('briefs').select('id')
  check(!signedOut.data?.length, 'a signed-out caller sees no briefs')

  const email = await newClient().auth.signUp({ email: `rls-check-${Date.now()}@gmail.com`, password: crypto.randomUUID() })
  check(/sign-?ups are closed/i.test(email.error?.message ?? ''), 'email sign-up is refused by the hook', email.error?.message ?? 'an account was created')
} finally {
  for (const who of [a, b]) {
    if (!who) continue
    const { error } = await who.db.rpc('delete_my_account')
    if (error) console.log(`Could not remove demo user ${who.name}: ${error.message}`)
  }
}

console.log(failures ? `\n${failures} check(s) failed.` : '\nAll checks passed.')
process.exit(failures ? 1 : 0)
