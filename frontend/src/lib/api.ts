import type { AgreedItem, AnalyzeResponse, OpenField, ReplyAnswer, ScopeFlag, Template } from '../types/brief'
import { supabase } from './supabase'

/** A failed call, with a sentence that can be shown as it is. `status` is 0 when no answer came back. */
export class ApiError extends Error {
  status: number
  constructor(message: string, status: number) {
    super(message)
    this.status = status
  }
}

const SOMETHING_WRONG = 'Something went wrong. Please try again.'

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let res: Response
  try {
    res = await fetch(`/api${path}`, {
      signal: AbortSignal.timeout(90_000),
      ...init,
      headers: { 'Content-Type': 'application/json', ...init?.headers },
    })
  } catch (e) {
    console.warn('Request failed', path, e)
    const slow = e instanceof Error && e.name === 'TimeoutError'
    throw new ApiError(slow ? 'This took too long. Please try again.' : 'BriefReady cannot reach its server just now. Check your connection and try again.', 0)
  }
  if (!res.ok) {
    // The server no longer accepts this login: go back to the front page.
    if (res.status === 401) await supabase?.auth.signOut({ scope: 'local' })
    const body = await res.json().catch(() => null)
    // Only the server's own sentences are shown; a proxy's error page or a validation list is not.
    throw new ApiError(typeof body?.detail === 'string' ? body.detail : SOMETHING_WRONG, res.status)
  }
  return res.json().catch(() => {
    throw new ApiError(SOMETHING_WRONG, res.status)
  }) as Promise<T>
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

/**
 * Which of the open decisions does this reply answer? Proposes answers; the user decides which to apply.
 * `ourLines` are lines of the text that are our own questions, never to be quoted as the client's words.
 */
export async function reconcile(text: string, templateId: string, openFields: OpenField[], ourLines: string[] = []): Promise<ReplyAnswer[]> {
  const res = await request<{ answers: ReplyAnswer[] }>('/reconcile', {
    method: 'POST',
    headers: await loginHeader(),
    body: JSON.stringify({ text, template_id: templateId, open_fields: openFields, our_lines: ourLines }),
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
    signal: AbortSignal.timeout(300_000), // a recording can take a while to upload
    headers: { ...(await loginHeader()), 'Content-Type': 'application/octet-stream' },
    body: file,
  })
}

export async function getTranscription(jobId: string): Promise<TranscriptionProgress> {
  return request(`/transcribe/${encodeURIComponent(jobId)}`, { headers: await loginHeader() })
}
