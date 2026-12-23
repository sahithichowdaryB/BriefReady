import { useState } from 'react'
import { Button, Dropdown } from '../widgets'
import type { ManagedTemplate } from '../lib/templates'

interface Props {
  templates: ManagedTemplate[]
  loading: boolean
  onAnalyse: (text: string, templateId: string) => void
  /** Text to start with, for the product tour. */
  initialText?: string
}

export function PasteInput({ templates, loading, onAnalyse, initialText = '' }: Props) {
  const [text, setText] = useState(initialText)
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
          {loading ? 'Briefing…' : 'Brief'}
        </Button>
        <Dropdown label="Project type" value={templateId} options={options} onChange={setChosen} />
      </div>
    </form>
  )
}
