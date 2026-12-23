import type { AnalyzeResponse, OpenField, ReplyAnswer, Template } from '../types/brief'
import { supabase } from './supabase'

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`/api${path}`, {
    ...init,
    headers: { 'Content-Type': 'application/json', ...init?.headers },
  })
  if (!res.ok) {
    // The server no longer accepts this login: go back to the login page.
    if (res.status === 401) await supabase?.auth.signOut({ scope: 'local' })
    const body = await res.json().catch(() => null)
    throw new Error(body?.detail ?? `Request failed (${res.status})`)
  }
  return res.json() as Promise<T>
}

/** The signed-in user's token. supabase-js refreshes it first when it is about to expire. */
async function loginHeader(): Promise<Record<string, string>> {
  const { data } = (await supabase?.auth.getSession()) ?? { data: { session: null } }
  return data.session ? { Authorization: `Bearer ${data.session.access_token}` } : {}
}

export function getTemplates(): Promise<Template[]> {
  return request('/templates')
}

export async function analyze(text: string, templateId?: string): Promise<AnalyzeResponse> {
  return request('/analyze', {
    method: 'POST',
    headers: await loginHeader(),
    body: JSON.stringify({ text, template_id: templateId || null }),
  })
}

/** Which of the open decisions does this reply answer? Proposes answers; the user decides which to apply. */
export async function reconcile(text: string, templateId: string, openFields: OpenField[]): Promise<ReplyAnswer[]> {
  const res = await request<{ answers: ReplyAnswer[] }>('/reconcile', {
    method: 'POST',
    headers: await loginHeader(),
    body: JSON.stringify({ text, template_id: templateId, open_fields: openFields }),
  })
  return res.answers
}

/** Reword the clarification email from one instruction. The server refuses a rewrite that drops a question. */
export async function refineEmail(email: string, instruction: string): Promise<string> {
  const res = await request<{ email: string }>('/refine', {
    method: 'POST',
    headers: await loginHeader(),
    body: JSON.stringify({ email, instruction }),
  })
  return res.email
}
