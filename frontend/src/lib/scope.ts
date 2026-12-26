import type { AgreedItem, BriefItem, ScopeCheck } from '../types/brief'
import type { Edits } from './edits.ts'

// Only types are imported, so this file runs under plain Node as well (see tests/).

/** Where a kept scope check lives in Edits, alongside the per-field edits and never clashing with a field id. */
export const scopeKey = (id: string) => `scope:${id}`

/** What was agreed: the Confirmed items, in the words the brief holds them (the field's name if it has no summary). */
export function agreedOf(items: Pick<BriefItem, 'field' | 'field_label' | 'label' | 'summary'>[]): AgreedItem[] {
  return items
    .filter((i) => i.label === 'confirmed')
    .map((i) => ({ field: i.field, summary: (i.summary ?? '').trim() || i.field_label }))
}

/** The scope checks the user has kept, oldest message first. */
export function scopeChecksOf(edits: Edits): ScopeCheck[] {
  return Object.entries(edits)
    .filter(([key, edit]) => key.startsWith(scopeKey('')) && edit.scope)
    .map(([, edit]) => edit.scope as ScopeCheck)
    .sort((a, b) => a.received_on.localeCompare(b.received_on) || a.at.localeCompare(b.at))
}

/** One line for a flag: what the client asked for, and for a change, which agreed item it alters. */
export function flagLine(flag: { kind: 'outside' | 'changes'; summary: string; related_field: string | null }, labelOf: (field: string) => string): string {
  return flag.kind === 'changes' && flag.related_field ? `Changes ${labelOf(flag.related_field)}: ${flag.summary}` : `Beyond the agreement: ${flag.summary}`
}
