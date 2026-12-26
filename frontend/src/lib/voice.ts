/** Voice input: a call recording becomes text for the paste box. The server does the transcribing; this only waits for it. */

export const AUDIO_FORMATS = ['mp3', 'm4a', 'mp4', 'wav', 'flac', 'ogg', 'opus', 'webm', 'amr'] as const
export const MAX_AUDIO_MB = 25

/** The file's format as the server expects it ("mp3"), or null if it is not one we accept. */
export function audioFormat(name: string): string | null {
  const ext = name.includes('.') ? name.split('.').pop()!.toLowerCase() : ''
  return (AUDIO_FORMATS as readonly string[]).includes(ext) ? ext : null
}

/** Why a file cannot be uploaded, or null if it can. */
export function audioProblem(file: { name: string; size: number }): string | null {
  if (!audioFormat(file.name)) return `This file type is not supported. Use ${AUDIO_FORMATS.join(', ')}.`
  if (file.size === 0) return 'This file is empty.'
  if (file.size > MAX_AUDIO_MB * 1024 * 1024) return `This recording is larger than ${MAX_AUDIO_MB} MB.`
  return null
}

/** Put a transcript after whatever is already in the box, separated by a blank line. */
export function appendTranscript(existing: string, transcript: string): string {
  const before = existing.trimEnd()
  return before ? `${before}\n\n${transcript}` : transcript
}

interface Api {
  start: (file: Blob, format: string) => Promise<{ job_id: string }>
  progress: (jobId: string) => Promise<{ status: 'pending' | 'done' | 'failed'; text: string; detail: string }>
}

export interface PollOptions {
  everyMs?: number
  /** Give up after this long. Long calls take a few minutes. */
  maxMs?: number
  sleep?: (ms: number) => Promise<void>
  cancelled?: () => boolean
}

/** Upload, then wait for the transcript. Rejects with a message fit to show the user. */
export async function transcribe(file: File, api: Api, options: PollOptions = {}): Promise<string> {
  const { everyMs = 3000, maxMs = 20 * 60_000, sleep = (ms) => new Promise((r) => setTimeout(r, ms)), cancelled = () => false } = options
  const problem = audioProblem(file)
  if (problem) throw new Error(problem)

  const { job_id } = await api.start(file, audioFormat(file.name)!)
  for (let waited = 0; waited <= maxMs; waited += everyMs) {
    if (cancelled()) throw new Error('Cancelled')
    const p = await api.progress(job_id)
    if (p.status === 'done') return p.text
    if (p.status === 'failed') throw new Error(p.detail || 'The recording could not be transcribed.')
    await sleep(everyMs)
  }
  throw new Error('Transcribing is taking too long. Try a shorter recording.')
}
