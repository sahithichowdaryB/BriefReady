import { useState } from 'react'
import {
  copyDraft,
  editDraft,
  newDraft,
  removeTemplate,
  saveTemplate,
  type ManagedTemplate,
  type TemplateDraft,
} from '../lib/templates'
import { Button } from '../widgets'
import { busyWhile } from '../lib/busy'
import { useBusy } from '../lib/useBusy'
import { PriorityBadge } from './LabelBadge'
import { TemplateEditor } from './TemplateEditor'

interface Props {
  templates: ManagedTemplate[]
  /** Whether templates can be created and changed (the database is set up). */
  editable: boolean
  problem: string | null
  /** The templates are still being fetched. */
  loading: boolean
  onChanged: () => Promise<void>
}

interface Editing {
  draft: TemplateDraft
  copyOf: string | null
}

/** Your checklists: what BriefReady measures a request against. Add, change and delete them here. */
export function TemplatesPage({ templates, editable, problem, loading, onChanged }: Props) {
  useBusy(loading, 'Loading your templates…', true)
  const [editing, setEditing] = useState<Editing | null>(null)
  const [message, setMessage] = useState<string | null>(null)

  if (editing) {
    return (
      <TemplateEditor
        key={editing.draft.rowId ?? 'new'}
        initial={editing.draft}
        copyOf={editing.copyOf}
        onCancel={() => setEditing(null)}
        onSave={async (draft) => {
          await saveTemplate(draft)
          await onChanged()
          setEditing(null)
          setMessage('Template saved.')
        }}
      />
    )
  }

  const remove = async (t: ManagedTemplate) => {
    if (!window.confirm(`Delete "${t.name}"? Briefs you already saved keep their results.`)) return
    try {
      await busyWhile('Deleting your template…', async () => {
        await removeTemplate(t.rowId)
        await onChanged()
      })
      setMessage('Template deleted.')
    } catch (e) {
      setMessage(e instanceof Error ? e.message : 'Could not delete the template.')
    }
  }

  return (
    <div className="page-in">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="page-title">Templates</h2>
        </div>
        {editable && (
          <div className="flex flex-wrap gap-2">
            <Button
              variant="primary"
              icon="plus"
              onClick={() => {
                setMessage(null)
                setEditing({ draft: newDraft(templates), copyOf: null })
              }}
            >
              New template
            </Button>
          </div>
        )}
      </div>

      {problem && (
        <p role="status" className="mt-4 border-l-2 border-ink bg-white px-4 py-3 text-sm shadow-sm">
          {problem}
        </p>
      )}
      {message && (
        <p role="status" className="mt-4 border-l-2 border-ink bg-white px-4 py-3 text-sm shadow-sm">
          {message}
        </p>
      )}

      <div className="stagger mt-6 grid gap-6 xl:grid-cols-2">
        {templates.map((t) => (
          <section key={t.id} data-tour={t.id === templates[0]?.id ? 'template-card' : undefined} className="card p-5">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="font-semibold">{t.name}</h3>
                  {!t.canDelete && editable && (
                    <span className="rounded-md border border-neutral-300 px-1.5 py-0.5 text-[10px] font-semibold tracking-wider text-neutral-500 uppercase">
                      Always kept
                    </span>
                  )}
                </div>
                <p className="mt-1 text-sm leading-6 text-neutral-500">{t.description}</p>
              </div>
              <span className="shrink-0 rounded-full border border-neutral-300 px-2.5 py-0.5 text-xs font-medium">
                {t.fields.length} decisions
              </span>
            </div>

            {editable && (
              <div className="mt-4 flex flex-wrap items-center gap-2">
                <Button
                  size="sm"
                  onClick={() => {
                    setMessage(null)
                    setEditing({ draft: editDraft(t), copyOf: null })
                  }}
                >
                  Edit
                </Button>
                <Button
                  size="sm"
                  onClick={() => {
                    setMessage(null)
                    setEditing({ draft: copyDraft(t), copyOf: t.name })
                  }}
                >
                  Duplicate
                </Button>
                {t.canDelete ? (
                  <Button variant="ghost" size="sm" onClick={() => remove(t)}>
                    Delete
                  </Button>
                ) : (
                  <span className="text-xs text-neutral-500">Used whenever no other template fits, so it cannot be deleted.</span>
                )}
              </div>
            )}

            <ol className="mt-4 divide-y divide-neutral-100 border-t border-neutral-100">
              {t.fields.map((f, n) => (
                <li key={f.id} className="flex items-start gap-3 py-3 text-sm">
                  <span className="w-5 shrink-0 pt-0.5 text-xs text-neutral-400 tabular-nums">{n + 1}</span>
                  <span className="min-w-0 flex-1">
                    <span className="font-medium">{f.label}</span>
                    <span className="mt-0.5 block text-xs leading-5 text-neutral-500">{f.description}</span>
                  </span>
                  <PriorityBadge priority={f.default_priority} />
                </li>
              ))}
            </ol>
          </section>
        ))}
      </div>
    </div>
  )
}
