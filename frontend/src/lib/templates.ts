import type { Priority, Template } from '../types/brief'
import { getTemplates } from './api'
import { randomHex } from './random'
import { supabase } from './supabase'

// These match the limits the database and the backend enforce.
export const LIMITS = { fields: 30, name: 80, description: 500, label: 80, fieldDescription: 400, question: 300 }

/** A template plus its database row. Every template can be edited; only General cannot be deleted. */
export interface ManagedTemplate extends Template {
  rowId: string
  canDelete: boolean
}

export interface FieldDraft {
  /** Kept stable once a decision exists, so saved analyses and the model's output keep matching it. */
  id?: string
  label: string
  description: string
  default_priority: Priority
  question: string
}

export interface TemplateDraft {
  /** Set when editing a saved template; absent for a new one or a copy. */
  rowId?: string
  name: string
  description: string
  fields: FieldDraft[]
}

export interface TemplateLoad {
  templates: ManagedTemplate[]
  /** False when only the built-in set could be loaded (no database), so there is nothing to edit. */
  editable: boolean
  problem: string | null
}

interface Row {
  id: string
  slug: string
  name: string
  description: string
  fields: Template['fields']
}

/** The one template that can never be deleted: it is the fallback when nothing else fits a request. */
export const GENERAL = 'general'
const CUSTOM_PREFIX = 'custom_'

function order(a: ManagedTemplate, b: ManagedTemplate): number {
  // Starter templates first, General after them, then the ones the user wrote; each by name.
  const rank = (t: ManagedTemplate) => (t.id.startsWith(CUSTOM_PREFIX) ? 2 : t.id === GENERAL ? 1 : 0)
  return rank(a) - rank(b) || a.name.localeCompare(b.name)
}

/**
 * The templates this user can use. From the database when it is set up (the first visit copies the
 * starter set to the user); otherwise the built-in set, read-only.
 */
export async function fetchTemplates(): Promise<TemplateLoad> {
  let problem: string | null = null

  if (supabase) {
    // Copies the starter set on a user's first visit and does nothing after that. If it fails, the
    // templates already in the table are still the right ones to show, so read them regardless:
    // falling back to the built-in set here would bring deleted templates back on screen.
    const setup = await supabase.rpc('ensure_my_templates')
    const { data, error } = await supabase.from('templates').select('id, slug, name, description, fields')

    if (!error && data && data.length > 0) {
      const templates = (data as Row[])
        .map((r): ManagedTemplate => ({
          id: r.slug,
          rowId: r.id,
          canDelete: r.slug !== GENERAL,
          name: r.name,
          description: r.description,
          fields: r.fields,
        }))
        .sort(order)
      return { templates, editable: true, problem: null }
    }
    if (error || setup.error) console.error('Could not load templates', error?.message ?? setup.error?.message)
    problem = 'Your own templates could not be loaded just now, so the built-in ones are shown and cannot be edited.'
  }

  const builtIn = await getTemplates()
  return {
    templates: builtIn.map((t) => ({ ...t, rowId: '', canDelete: false })),
    editable: false,
    problem,
  }
}

function slugify(text: string): string {
  return text.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 40) || 'decision'
}

/** Give every new decision an id from its label, unique within the template. */
function withIds(fields: FieldDraft[]): Template['fields'] {
  const taken = new Set(fields.flatMap((f) => (f.id ? [f.id] : [])))
  return fields.map((f) => {
    let id = f.id
    if (!id) {
      const base = slugify(f.label)
      id = base
      for (let n = 2; taken.has(id); n++) id = `${base}_${n}`
      taken.add(id)
    }
    return {
      id,
      label: f.label.trim(),
      description: f.description.trim(),
      default_priority: f.default_priority,
      question: f.question.trim(),
    }
  })
}

/** The first thing wrong with a draft, in plain words, or null. */
export function validateDraft(draft: TemplateDraft): string | null {
  if (!draft.name.trim()) return 'Give the template a name.'
  if (!draft.description.trim()) return 'Describe what kind of project this template is for.'
  if (draft.fields.length === 0) return 'Add at least one decision.'
  if (draft.fields.length > LIMITS.fields) return `A template can have at most ${LIMITS.fields} decisions.`
  for (const [n, f] of draft.fields.entries()) {
    if (!f.label.trim()) return `Decision ${n + 1} needs a name.`
    if (!f.question.trim()) return `Decision ${n + 1} (${f.label.trim()}) needs a question for the client.`
  }
  return null
}

function client() {
  if (!supabase) throw new Error('Templates cannot be saved here.')
  return supabase
}

export async function saveTemplate(draft: TemplateDraft): Promise<void> {
  const problem = validateDraft(draft)
  if (problem) throw new Error(problem)

  const values = { name: draft.name.trim(), description: draft.description.trim(), fields: withIds(draft.fields) }
  const query = draft.rowId
    ? client()
        .from('templates')
        .update({ ...values, updated_at: new Date().toISOString() })
        .eq('id', draft.rowId)
    : client()
        .from('templates')
        .insert({ ...values, slug: `custom_${randomHex(16)}` })
  // .single() fails when no row matched, so a template that is not yours cannot look saved.
  const { error } = await query.select('id').single()
  if (error) {
    console.error('Could not save the template', error.message)
    throw new Error('The template could not be saved just now. Please try again.')
  }
}

export async function removeTemplate(rowId: string): Promise<void> {
  // .select() returns the deleted rows, so a refused delete (General) is noticed rather than assumed.
  const { data, error } = await client().from('templates').delete().eq('id', rowId).select('id')
  if (error) {
    console.error('Could not delete the template', error.message)
    throw new Error('The template could not be deleted just now. Please try again.')
  }
  if (!data || data.length === 0) throw new Error('This template cannot be deleted.')
}

const toFields = (t: Template): FieldDraft[] => t.fields.map((f) => ({ ...f }))

/** Edit a saved template in place. */
export const editDraft = (t: ManagedTemplate): TemplateDraft => ({
  rowId: t.rowId,
  name: t.name,
  description: t.description,
  fields: toFields(t),
})

/** A new template starting from a copy of an existing one (decision ids are issued afresh). */
export const copyDraft = (t: Template): TemplateDraft => ({
  name: `${t.name} (my copy)`.slice(0, LIMITS.name),
  description: t.description,
  fields: toFields(t).map(({ id: _id, ...rest }) => rest),
})

/** A new template starts from the general checklist, which fits any project. */
export function newDraft(templates: Template[]): TemplateDraft {
  const general = templates.find((t) => t.id === GENERAL)
  return {
    name: '',
    description: '',
    fields: general ? toFields(general).map(({ id: _id, ...rest }) => rest) : [],
  }
}
