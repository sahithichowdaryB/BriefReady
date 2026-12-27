import type { Contradiction } from '../types/brief'

/** A conflict is two statements that contradict; a risk is one that rests on something still undecided. */
export const kindOf = (c: Pick<Contradiction, 'kind' | 'source'>): 'conflict' | 'risk' =>
  // Saved before the two were told apart: the only rule there was finds a deadline at risk.
  c.kind ?? (c.source === 'rule' ? 'risk' : 'conflict')

/** "1 conflict and 2 risks", or "" when there are neither. */
export function countProblems(list: Pick<Contradiction, 'kind' | 'source'>[]): string {
  return (['conflict', 'risk'] as const)
    .map((kind) => [list.filter((c) => kindOf(c) === kind).length, kind] as const)
    .filter(([n]) => n > 0)
    .map(([n, kind]) => `${n} ${kind}${n === 1 ? '' : 's'}`)
    .join(' and ')
}
