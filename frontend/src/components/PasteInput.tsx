import { useEffect, useRef, useState } from 'react'
import { Button, Dropdown } from '../widgets'
import { getTranscription, startTranscription } from '../lib/api'
import type { Sample } from '../lib/samples'
import type { ManagedTemplate } from '../lib/templates'
import { appendTranscript, AUDIO_FORMATS, transcribe } from '../lib/voice'

interface Props {
  templates: ManagedTemplate[]
  loading: boolean
  onAnalyse: (text: string, templateId: string) => void
  /** Text to start with, for the product tour. */
  initialText?: string
  /** Made-up requests to try, for the demo. The first one starts filled in. */
  samples?: Sample[]
  /** Offer to upload a call recording. Off in the product tour, which never calls the server. */
  voice?: boolean
}

export function PasteInput({ templates, loading, onAnalyse, initialText = '', samples, voice = false }: Props) {
  const [text, setText] = useState(samples?.[0]?.text ?? initialText)
  const [hearing, setHearing] = useState(false)
  const [voiceError, setVoiceError] = useState<string | null>(null)
  const fileInput = useRef<HTMLInputElement>(null)
  const leftPage = useRef(false)
  useEffect(() => () => void (leftPage.current = true), [])

  async function hear(file: File) {
    setVoiceError(null)
    setHearing(true)
    try {
      const transcript = await transcribe(file, { start: startTranscription, progress: getTranscription }, { cancelled: () => leftPage.current })
      setText((current) => appendTranscript(current, transcript))
    } catch (err) {
      if (!leftPage.current) setVoiceError(err instanceof Error ? err.message : 'The recording could not be transcribed.')
    } finally {
      if (!leftPage.current) setHearing(false)
    }
  }
  const [chosen, setChosen] = useState('')
  // A template deleted since it was picked no longer counts.
  const templateId = templates.some((t) => t.id === chosen) ? chosen : ''
  const options = [{ value: '', label: 'Detect project type' }, ...templates.map((t) => ({ value: t.id, label: t.name }))]

  return (
    <form
      className="card p-5"
      onSubmit={(e) => {
        e.preventDefault()
        if (text.trim()) onAnalyse(text, templateId)
      }}
    >
      <label htmlFor="request" className="eyebrow mb-3 flex">
        Paste the client's request
      </label>
      {samples && (
        <div role="group" aria-label="Sample requests" className="mb-3 flex flex-wrap items-center gap-2">
          <span className="text-xs text-neutral-600">Try a sample:</span>
          {samples.map((s) => (
            <Button key={s.id} size="sm" variant={text === s.text ? 'primary' : 'secondary'} aria-pressed={text === s.text} onClick={() => setText(s.text)}>
              {s.label}
            </Button>
          ))}
        </div>
      )}
      <textarea
        id="request"
        data-tour="paste-box"
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder="Paste the whole thread: email, WhatsApp, anything."
        rows={9}
        className="input resize-y border-dashed p-4 leading-relaxed"
      />
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <Button type="submit" variant="primary" disabled={loading || !text.trim()} data-tour="brief-button">
          {loading ? 'Analysing…' : 'Analyse'}
        </Button>
        <Dropdown label="Project type" value={templateId} options={options} onChange={setChosen} />
        {voice && (
          <>
            <input
              ref={fileInput}
              type="file"
              accept={AUDIO_FORMATS.map((f) => `.${f}`).join(',')}
              className="hidden"
              aria-label="Call recording"
              onChange={(e) => {
                const file = e.target.files?.[0]
                e.target.value = ''
                if (file) void hear(file)
              }}
            />
            <Button variant="secondary" disabled={loading || hearing} onClick={() => fileInput.current?.click()}>
              {hearing ? 'Transcribing…' : 'Upload Voice Recording'}
            </Button>
          </>
        )}
      </div>
      {voiceError && (
        <p className="mt-3 text-xs text-neutral-500" role="alert">
          {voiceError}
        </p>
      )}
    </form>
  )
}
