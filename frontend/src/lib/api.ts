import type { AgreedItem, AnalyzeResponse, OpenField, ReplyAnswer, ScopeFlag, Template } from '../types/brief'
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

/** Does this later message ask for more than was agreed? Proposes flags with the client's own words; changes nothing. */
export async function checkScope(text: string, templateId: string, agreed: AgreedItem[]): Promise<ScopeFlag[]> {
  const res = await request<{ flags: ScopeFlag[] }>('/scope', {
    method: 'POST',
    headers: await loginHeader(),
    body: JSON.stringify({ text, template_id: templateId, agreed }),
  })
  return res.flags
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

export interface TranscriptionProgress {
  status: 'pending' | 'done' | 'failed'
  text: string
  detail: string
}

/** Upload a call recording. The file is sent as the raw request body; the answer is a job to poll. */
export async function startTranscription(file: Blob, format: string): Promise<{ job_id: string }> {
  return request(`/transcribe?format=${encodeURIComponent(format)}`, {
    method: 'POST',
    headers: { ...(await loginHeader()), 'Content-Type': 'application/octet-stream' },
    body: file,
  })
}

export async function getTranscription(jobId: string): Promise<TranscriptionProgress> {
  return request(`/transcribe/${encodeURIComponent(jobId)}`, { headers: await loginHeader() })
}
