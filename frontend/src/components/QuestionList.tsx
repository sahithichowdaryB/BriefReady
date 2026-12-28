import { Button } from '../widgets'
import type { ViewContradiction, ViewVague } from '../lib/edits'
import type { BriefItem, Priority } from '../types/brief'
import { ConflictBadge, PriorityBadge, RiskBadge, VagueBadge } from './LabelBadge'
import { kindOf } from '../lib/problems'
import { useCopy } from '../lib/useCopy'

const ORDER: Record<Priority, number> = { critical: 0, important: 1, optional: 2 }

export function QuestionList({
  items,
  conflicts,
  vague,
}: {
  items: BriefItem[]
  conflicts: ViewContradiction[]
  vague: ViewVague[]
}) {
  const { copy: copyToClipboard, label } = useCopy()
  const questions = items
    .filter((i) => i.question)
    .sort((a, b) => ORDER[a.priority] - ORDER[b.priority])

  // An unresolved conflict holds up a quote more than anything else, so it comes first.
  const conflictQuestions = conflicts.filter((c) => !c.dismissed && c.question)
  const all = [
    ...conflictQuestions.map((c) => ({ key: c.id, text: c.question as string, conflict: kindOf(c) })),
    ...questions.map((i) => ({ key: i.field, text: i.question as string, priority: i.priority })),
    // Vague wording sharpens the brief rather than holding up the quote, so it comes last.
    ...vague.filter((v) => !v.dismissed && v.question).map((v) => ({ key: v.id, text: v.question as string, vague: true as const })),
  ]

  const copy = async () => {
    const text = all.map((q, n) => `${n + 1}. ${q.text}`).join('\n')
    await copyToClipboard(text)
  }

  return (
    <section data-tour="questions" className="card h-full p-5">
      <div className="mb-4 flex items-center justify-between">
        <h2 className="eyebrow">Questions to send</h2>
        <Button size="sm" onClick={copy} disabled={!all.length}>
          {label('Copy questions')}
        </Button>
      </div>
      {all.length ? (
        <ol className="space-y-3">
          {all.map((q) => (
            <li key={q.key} className="flex items-start gap-3 text-sm leading-6">
              {'conflict' in q ? q.conflict === 'risk' ? <RiskBadge /> : <ConflictBadge /> : 'vague' in q ? <VagueBadge /> : <PriorityBadge priority={q.priority} />}
              <span>{q.text}</span>
            </li>
          ))}
        </ol>
      ) : (
        <p className="text-sm text-neutral-500">Nothing left to ask. Every decision is settled.</p>
      )}
    </section>
  )
}
