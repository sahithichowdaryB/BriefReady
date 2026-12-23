import { useState } from 'react'
import { Button, Dropdown, IconButton } from '../widgets'
import { useBusy } from '../lib/useBusy'
import { randomHex } from '../lib/random'
import { LIMITS, type FieldDraft, type TemplateDraft, validateDraft } from '../lib/templates'
import type { Priority } from '../types/brief'

interface Props {
  initial: TemplateDraft
  /** Set when this is a copy of another template, to explain that the original is untouched. */
  copyOf: string | null
  onSave: (draft: TemplateDraft) => Promise<void>
  onCancel: () => void
}

type EditorField = FieldDraft & { key: string }

const PRIORITIES: { value: Priority; text: string }[] = [
  { value: 'critical', text: 'Critical' },
  { value: 'important', text: 'Important' },
  { value: 'optional', text: 'Optional' },
]

const newKey = () => randomHex(8)

const PRIORITY_OPTIONS = PRIORITIES.map((p) => ({ value: p.value, label: p.text }))

export function TemplateEditor({ initial, copyOf, onSave, onCancel }: Props) {
  const [name, setName] = useState(initial.name)
  const [description, setDescription] = useState(initial.description)
  const [fields, setFields] = useState<EditorField[]>(() => initial.fields.map((f) => ({ ...f, key: newKey() })))
  const [saving, setSaving] = useState(false)
  useBusy(saving, 'Saving your template…')
  const [error, setError] = useState<string | null>(null)

  const update = (key: string, patch: Partial<FieldDraft>) =>
    setFields((all) => all.map((f) => (f.key === key ? { ...f, ...patch } : f)))

  const move = (index: number, by: -1 | 1) =>
    setFields((all) => {
      const target = index + by
      if (target < 0 || target >= all.length) return all
      const next = [...all]
      ;[next[index], next[target]] = [next[target], next[index]]
      return next
    })

  const add = () =>
    setFields((all) => [
      ...all,
      { key: newKey(), label: '', description: '', default_priority: 'important', question: '' },
    ])

  const save = async (e: React.FormEvent) => {
    e.preventDefault()
    const draft: TemplateDraft = {
      rowId: initial.rowId,
      name,
      description,
      fields: fields.map(({ key: _key, ...rest }) => rest),
    }
    const problem = validateDraft(draft)
    if (problem) return setError(problem)

    setSaving(true)
    setError(null)
    try {
      await onSave(draft)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save the template.')
      setSaving(false)
    }
  }

  const title = initial.rowId ? 'Edit template' : copyOf ? 'Duplicate template' : 'New template'

  return (
    <form onSubmit={save}>
      <Button variant="link" className="mb-4" onClick={onCancel}>
        ← Back to templates
      </Button>
      <h2 className="text-2xl font-semibold tracking-tight">{title}</h2>
      {copyOf && (
        <p className="mt-1 max-w-2xl text-sm text-neutral-500">This is a copy of "{copyOf}". The original stays exactly as it is.</p>
      )}

      <section className="card mt-6 space-y-4 p-5">
        <label className="block text-sm">
          <span className="mb-1.5 block font-medium">Name</span>
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={LIMITS.name}
            placeholder="For example: Booking system"
            className="input"
          />
        </label>
        <label className="block text-sm">
          <span className="mb-1.5 block font-medium">What kind of project is this for?</span>
          <textarea
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            maxLength={LIMITS.description}
            rows={2}
            placeholder="For example: A website where customers book appointments or classes online."
            className="input resize-y"
          />
        </label>
      </section>

      <div className="mt-6 flex items-end justify-between">
        <div>
          <h3 className="eyebrow">Decisions</h3>
        </div>
      </div>

      <ol className="mt-3 space-y-3">
        {fields.map((f, i) => (
          <li key={f.key} className="card p-4">
            <div className="flex flex-wrap items-start gap-3">
              <span className="w-6 pt-2 text-xs text-neutral-400 tabular-nums">{i + 1}</span>
              <label className="min-w-48 flex-1 text-sm">
                <span className="sr-only">Decision {i + 1} name</span>
                <input
                  value={f.label}
                  onChange={(e) => update(f.key, { label: e.target.value })}
                  maxLength={LIMITS.label}
                  placeholder="Decision, for example: Opening hours"
                  className="input font-medium"
                />
              </label>
              <Dropdown
                label={`Decision ${i + 1} priority`}
                value={f.default_priority}
                options={PRIORITY_OPTIONS}
                onChange={(priority) => update(f.key, { default_priority: priority })}
              />
              <div className="flex gap-1">
                <IconButton icon="chevron" flip label={`Move decision ${i + 1} up`} onClick={() => move(i, -1)} disabled={i === 0} />
                <IconButton icon="chevron" label={`Move decision ${i + 1} down`} onClick={() => move(i, 1)} disabled={i === fields.length - 1} />
                <IconButton icon="trash" label={`Remove decision ${i + 1}`} onClick={() => setFields((all) => all.filter((x) => x.key !== f.key))} />
              </div>
            </div>

            <div className="mt-3 grid gap-3 pl-9 md:grid-cols-2">
              <label className="block text-xs">
                <span className="mb-1 block font-medium text-neutral-500">What counts as an answer</span>
                <textarea
                  value={f.description}
                  onChange={(e) => update(f.key, { description: e.target.value })}
                  maxLength={LIMITS.fieldDescription}
                  rows={2}
                  placeholder="Helps Claude spot it in the client's words"
                  className="input resize-y"
                />
              </label>
              <label className="block text-xs">
                <span className="mb-1 block font-medium text-neutral-500">Question to ask if it is missing</span>
                <textarea
                  value={f.question}
                  onChange={(e) => update(f.key, { question: e.target.value })}
                  maxLength={LIMITS.question}
                  rows={2}
                  placeholder="Written to the client, in plain words"
                  className="input resize-y"
                />
              </label>
            </div>
          </li>
        ))}
      </ol>

      <Button icon="plus" className="mt-3" onClick={add} disabled={fields.length >= LIMITS.fields}>
        Add a decision
      </Button>

      {error && (
        <p role="alert" className="mt-5 border-l-2 border-ink bg-white px-4 py-3 text-sm shadow-sm">
          {error}
        </p>
      )}

      <div className="mt-6 flex gap-3 border-t border-neutral-200 pt-5">
        <Button type="submit" variant="primary" disabled={saving}>
          {saving ? 'Saving…' : 'Save template'}
        </Button>
        <Button onClick={onCancel} disabled={saving}>
          Cancel
        </Button>
      </div>
    </form>
  )
}
