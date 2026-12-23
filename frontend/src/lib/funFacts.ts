/** A fact from the database, trimmed, with anything empty or duplicated dropped. */
export function cleanFacts(rows: { fact?: unknown }[]): string[] {
  const facts = rows.map((r) => (typeof r.fact === 'string' ? r.fact.trim() : '')).filter(Boolean)
  return [...new Set(facts)]
}

/** The facts in a random order (Fisher-Yates), so each wait starts somewhere different. Does not change the input. */
export function shuffle<T>(items: readonly T[], random: () => number = Math.random): T[] {
  const out = [...items]
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1))
    ;[out[i], out[j]] = [out[j], out[i]]
  }
  return out
}
