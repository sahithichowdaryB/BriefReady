import { createClient } from '@supabase/supabase-js'

/**
 * The browser only ever holds the public (publishable) key. What a user can read or
 * change is decided by the row-level security rules in supabase/schema.sql.
 * Without both values the app still works: saving is simply not offered.
 */
export const supabase =
  __SUPABASE_URL__ && __SUPABASE_KEY__ ? createClient(__SUPABASE_URL__, __SUPABASE_KEY__) : null
