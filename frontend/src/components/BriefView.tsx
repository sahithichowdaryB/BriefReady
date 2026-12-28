import { useState } from 'react'
import { Button, Dropdown, RowButton } from '../widgets'
import type { Edits, ItemEdit, ViewBrief, ViewItem } from '../lib/edits'
import { dateOf, dayOf } from '../lib/replies'
import { titleFor } from '../lib/briefs'
import type { Label } from '../types/brief'
import { LabelBadge } from './LabelBadge'

interface Props {
  brief: ViewBrief
  edits: Edits
  selectedField: string | null
  onSelect: (field: string) => void
  onEdit: (field: string, edit: ItemEdit | null) => void
}

const LABELS: { value: Label; text: string }[] = [
  { value: 'confirmed', text: 'Confirmed' },
  { value: 'unclear', text: 'Unclear' },
  { value: 'missing', text: 'Missing' },
]

const capital = (word: string) => word.charAt(0).toUpperCase() + word.slice(1)

const LABEL_OPTIONS = LABELS.map((l) => ({ value: l.value, label: l.text }))

function EditPanel({
  item,
  edit,
  onEdit,
  onClose,
}: {
  item: ViewItem
  edit: ItemEdit | undefined
  onEdit: (edit: ItemEdit | null) => void
  onClose: () => void
}) {
  const change = (patch: ItemEdit) => onEdit({ ...edit, ...patch })

  return (
    <div className="mx-2 mb-3 space-y-3 rounded-xl border border-neutral-200 bg-neutral-50 p-4 text-sm">
      <div>
        <span className="mb-1 block text-xs font-medium text-neutral-500">Status</span>
        <Dropdown label="Status" value={item.label} options={LABEL_OPTIONS} onChange={(label) => change({ label })} />
      </div>

      <label className="block">
        <span className="mb-1 block text-xs font-medium text-neutral-500">What is known (your wording)</span>
        <textarea
          value={edit?.summary ?? item.summary ?? ''}
          onChange={(e) => change({ summary: e.target.value })}
          rows={2}
          placeholder="For example: confirmed by phone on Tuesday, about 400 members"
          className="input resize-y"
        />
      </label>

      {item.label !== 'confirmed' && (
        <label className="flex items-center gap-2">
          <input
            type="checkbox"
            checked={edit?.skipQuestion ?? false}
            onChange={(e) => change({ skipQuestion: e.target.checked })}
            className="size-4 accent-ink"
          />
          <span>Don't ask the client about this</span>
        </label>
      )}

      {item.label === 'confirmed' && item.evidence.length === 0 && (
        <p className="border-l-2 border-ink pl-2 text-xs">
          The client's request has no words for this, so it is marked as added by you.
        </p>
      )}

      <div className="flex gap-2">
        <Button variant="primary" size="sm" onClick={onClose}>
          Done
        </Button>
        {edit && (
          <Button size="sm" onClick={() => onEdit(null)}>
            Reset to the analysis
          </Button>
        )}
      </div>
    </div>
  )
}

export function BriefView({ brief, edits, selectedField, onSelect, onEdit }: Props) {
  const [editing, setEditing] = useState<string | null>(null)
  const [history, setHistory] = useState<string | null>(null)
  const { settled, total } = brief.completeness
  const percent = total ? Math.round((settled / total) * 100) : 0

  return (
    <section data-tour="draft-brief" className="card p-5">
      <div className="mb-4 flex items-start justify-between gap-4">
        <div className="min-w-0">
          <h2 className="eyebrow">Draft brief</h2>
          <p className="mt-2 text-sm leading-6">
            <span className="font-semibold">{titleFor(brief)}</span>:{' '}
            {brief.objective}
          </p>
          <p className="mt-1 text-xs text-neutral-500">
            {brief.template_id === 'general'
              ? 'No specific template fits this project, so it was checked against the general checklist.'
              : `Checked against the ${brief.template_name} checklist.`}
          </p>
        </div>
        <div className="w-32 shrink-0 text-right">
          <p className="text-sm font-semibold">
            {settled} of {total} settled
          </p>
          <div
            role="progressbar"
            aria-valuenow={settled}
            aria-valuemin={0}
            aria-valuemax={total}
            aria-label="Decisions settled"
            className="mt-2 h-4 overflow-hidden rounded-md border-2 border-ink bg-neutral-200"
          >
            <div className="bar-fill h-full transition-all duration-700" style={{ width: `${percent}%` }} />
          </div>
        </div>
      </div>

      <ul className="stagger divide-y divide-neutral-100 border-t border-neutral-100">
        {brief.items.map((item) => (
          <li key={item.field}>
            <div className="flex items-start">
              <RowButton onClick={() => onSelect(item.field)} selected={item.field === selectedField}>
                <LabelBadge key={item.label} label={item.label} />
                <span className="leading-6">
                  <span className="font-semibold">{item.field_label}</span>
                  {item.summary && <span className="text-neutral-600"> · {item.summary}</span>}
                  {item.ambiguity && !item.edited && (
                    <span className="block text-xs text-neutral-500 italic">{item.ambiguity}</span>
                  )}
                  {item.addedByYou && <span className="block text-xs font-medium">Added by you, no client quote</span>}
                  {item.edited && !item.addedByYou && <span className="block text-xs text-neutral-500">Edited by you</span>}
                  {item.answers && item.answers.length > 0 && (
                    <span className="block text-xs text-neutral-500">
                      Client replied {dayOf(item.answers.at(-1)!.receivedOn)}: “{item.answers.at(-1)!.evidence[0]?.quote}”
                    </span>
                  )}
                </span>
              </RowButton>
              {((item.answers && item.answers.length > 0) || item.history.some((e) => e.kind === 'asked')) && (
                <Button
                  variant="ghost"
                  size="sm"
                  className="mt-2.5 shrink-0"
                  onClick={() => setHistory(history === item.field ? null : item.field)}
                  aria-expanded={history === item.field}
                  aria-label={`History of ${item.field_label}`}
                >
                  History
                </Button>
              )}
              <Button
                variant="ghost"
                size="sm"
                className="mt-2.5 shrink-0"
                onClick={() => setEditing(editing === item.field ? null : item.field)}
                aria-expanded={editing === item.field}
                aria-label={`Edit ${item.field_label}`}
              >
                Edit
              </Button>
            </div>
            {history === item.field && (
              <ol className="mx-2 mb-3 space-y-2 rounded-xl border border-neutral-200 bg-neutral-50 p-4 text-sm">
                {[...item.history]
                  .sort((a, b) => a.at.localeCompare(b.at))
                  .map((event, n) => (
                    <li key={n} className="flex gap-3">
                      <span className="w-32 shrink-0 text-xs text-neutral-500">{dateOf(event.at)}</span>
                      <span>
                        {event.kind === 'found'
                          ? event.evidence
                            ? `Found in the request: “${event.evidence.quote}”`
                            : 'Not mentioned in the request.'
                          : event.kind === 'answered'
                            ? `Client replied: “${event.evidence?.quote ?? ''}”${
                                event.change ? ` (${capital(event.change.from)} → ${capital(event.change.to)})` : ''
                              }${event.recordedAt && dateOf(event.recordedAt) !== dateOf(event.at) ? `. Recorded ${dateOf(event.recordedAt)}.` : ''}`
                            : event.kind === 'asked'
                              ? `Asked (you recorded it).${event.recordedAt && dateOf(event.recordedAt) !== dateOf(event.at) ? ` Recorded ${dateOf(event.recordedAt)}.` : ''}`
                              : event.kind}
                      </span>
                    </li>
                  ))}
              </ol>
            )}
            {editing === item.field && (
              <EditPanel
                item={item}
                edit={edits[item.field]}
                onEdit={(edit) => onEdit(item.field, edit)}
                onClose={() => setEditing(null)}
              />
            )}
          </li>
        ))}
      </ul>

    </section>
  )
}
