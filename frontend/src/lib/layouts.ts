import DEFAULT_HTML from './default-layout.html?raw'
import { supabase } from './supabase'

export const DEFAULT_LAYOUT_ID = 'default'

/** A PDF layout: an HTML page with {{placeholders}}. */
export interface Layout {
  id: string
  name: string
  html: string
}

/** The layout that ships with the app: used when the database cannot be reached. */
export const BUNDLED_LAYOUT: Layout = { id: DEFAULT_LAYOUT_ID, name: 'Standard brief', html: DEFAULT_HTML }

interface Row {
  slug: string
  user_id: string | null
  name: string
  html: string
}

/**
 * The layouts the PDF can use: the built-in one from the database (so it can be refreshed there),
 * and any the user saved earlier. Never fails: whatever happens, the bundled layout is there.
 */
export async function fetchLayouts(): Promise<Layout[]> {
  if (!supabase) return [BUNDLED_LAYOUT]

  const { data, error } = await supabase.from('pdf_templates').select('slug, user_id, name, html')
  if (error || !data) return [BUNDLED_LAYOUT]

  const rows = data as Row[]
  const layouts = rows.map((r): Layout => ({ id: r.slug, name: r.name, html: r.html }))
  if (!layouts.some((l) => l.id === DEFAULT_LAYOUT_ID)) layouts.push(BUNDLED_LAYOUT)
  // The built-in one first, then the others by name.
  const builtIn = new Set(rows.filter((r) => r.user_id === null).map((r) => r.slug))
  layouts.sort((a, b) => Number(builtIn.has(b.id)) - Number(builtIn.has(a.id)) || a.name.localeCompare(b.name))
  return layouts
}
