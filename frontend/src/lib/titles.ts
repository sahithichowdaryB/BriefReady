/** `title`, numbered if the name is already in use: "Bakery website", "Bakery website (2)", ... */
export function distinctTitle(title: string, taken: string[]): string {
  const used = new Set(taken.map((t) => t.toLowerCase()))
  let candidate = title
  for (let n = 2; used.has(candidate.toLowerCase()); n++) candidate = `${title} (${n})`
  return candidate
}

/** Names for a list, oldest first keeping its own. For briefs saved before names were numbered; nothing stored changes. */
export function distinctTitles(rows: { title: string; created_at: string }[]): string[] {
  const names = rows.map((r) => r.title)
  const taken: string[] = []
  for (const i of rows.map((_, i) => i).sort((a, b) => rows[a].created_at.localeCompare(rows[b].created_at))) {
    names[i] = distinctTitle(rows[i].title, taken)
    taken.push(names[i])
  }
  return names
}
