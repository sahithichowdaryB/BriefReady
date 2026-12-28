import { Button } from '../widgets'
import { longDay, suggestDate } from '../lib/dates'
import type { ViewVague } from '../lib/edits'
import { isValidReceivedDay, todayDay } from '../lib/replies'
import { CATEGORY_LABEL } from '../lib/vague'
import type { BriefItem } from '../types/brief'

interface Props {
  terms: ViewVague[]
  items: BriefItem[]
  selectedId: string | null
  onSelect: (id: string | null) => void
  onDismiss: (id: string) => void
  onRestore: (id: string) => void
  /** The day the client's message was sent (YYYY-MM-DD): what "tomorrow" and "by Friday" are counted from. */
  sentOn: string
  onSentOn: (day: string) => void
}

/** What the client wrote. A date's term is a kind of day ("a day of the week"), not their words, so it shows those. */
const wordsOf = (t: ViewVague) => (t.category === 'date' ? [...new Set(t.spans.map((s) => s.quote.trim()))] : [t.term]).map((w) => `“${w}”`).join(', ')

/** What each of the client's relative-day phrases would mean, as a guide to check with them: never an answer. */
function DateSuggestions({ term, sentOn }: { term: ViewVague; sentOn: string }) {
  const quotes = [...new Set(term.spans.map((s) => s.quote.trim()))]
  return (
    <ul className="mt-2 space-y-1 rounded-lg bg-neutral-50 px-3 py-2 text-sm">
      {quotes.map((quote) => {
        const guess = suggestDate(quote, sentOn)
        return (
          <li key={quote}>
            <span className="text-neutral-500">“{quote}” </span>
            {guess ? (
              <span className="font-medium">
                {guess.exact ? '→ ' : '→ could mean '}
                {guess.text}
              </span>
            ) : (
              <span className="text-neutral-500">→ no single day can be worked out from this</span>
            )}
          </li>
        )
      })}
      <li className="text-xs text-neutral-500">
        {term.resolved ? `Counted from ${longDay(sentOn)}, the day the message was sent.` : 'A suggestion only: check the date with the client.'}
      </li>
    </ul>
  )
}

/** Words the client used that sound like an answer but pin nothing down. Each can be asked about, or left. */
export function VagueTermsPanel({ terms, items, selectedId, onSelect, onDismiss, onRestore, sentOn, onSentOn }: Props) {
  if (terms.length === 0) return null
  const active = terms.filter((t) => !t.dismissed)
  const dismissed = terms.filter((t) => t.dismissed)
  const labelOf = (field: string) => items.find((i) => i.field === field)?.field_label ?? field

  const show = (t: ViewVague) => {
    onSelect(t.id)
    document.getElementById(`vague-${t.id}-0`)?.scrollIntoView({ block: 'center', behavior: 'smooth' })
  }

  return (
    <section aria-label="Vague wording" className="card p-5">
      <h2 className="eyebrow">Vague wording</h2>
      <p className="mt-1 text-xs text-neutral-500">
        Words that sound like an answer but leave room to disagree. Each one can be asked about.
      </p>

      {active.some((t) => t.category === 'date') && (
        <label className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl border border-neutral-200 bg-neutral-50 px-3 py-2 text-sm">
          <span className="font-medium">Message sent on</span>
          <input
            type="date"
            value={sentOn}
            max={todayDay()}
            onChange={(e) => isValidReceivedDay(e.target.value) && onSentOn(e.target.value)}
            className="rounded-lg border border-neutral-300 bg-white px-2 py-1 text-sm"
          />
          <span className="text-xs text-neutral-500">Days like “tomorrow” are counted from here.</span>
        </label>
      )}

      {active.length === 0 ? (
        <p className="mt-3 text-sm text-neutral-500">You marked everything found as fine as it is.</p>
      ) : (
        <ul className="mt-4 grid gap-3 md:grid-cols-2">
          {active.map((t) => (
            <li key={t.id} className={`flex flex-col rounded-xl border p-4 ${t.id === selectedId ? 'border-accent bg-accent-soft/40' : 'border-neutral-200'}`}>
              <div className="flex flex-wrap items-baseline gap-x-2">
                <span className="font-semibold">{wordsOf(t)}</span>
                <span className="text-[10px] font-semibold tracking-wider text-neutral-500 uppercase">
                  {CATEGORY_LABEL[t.category]}
                </span>
                {t.spans.length > 1 && <span className="text-xs text-neutral-500">× {t.spans.length}</span>}
              </div>
              <p className="mt-1 text-sm text-neutral-700">
                {t.resolved
                  ? 'Worked out from the day the message was sent, so there is nothing to ask.'
                  : (t.question ??
                    (t.covered_by ? `Already asked about, under “${labelOf(t.covered_by)}”.` : 'Nothing to ask about this one.'))}
              </p>
              {t.category === 'date' && <DateSuggestions term={t} sentOn={sentOn} />}
              <div className="mt-auto flex gap-2 pt-3">
                <Button size="sm" onClick={() => show(t)}>
                  Show in request
                </Button>
                <Button variant="ghost" size="sm" onClick={() => onDismiss(t.id)}>
                  Fine as it is
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}

      {dismissed.length > 0 && (
        <details className="mt-3 text-sm">
          <summary className="cursor-pointer text-xs font-medium text-neutral-500">
            {dismissed.length} marked as fine as it is
          </summary>
          <ul className="mt-2 space-y-1">
            {dismissed.map((t) => (
              <li key={t.id} className="flex items-center justify-between gap-3 text-neutral-600">
                <span>{wordsOf(t)}</span>
                <Button variant="link" size="sm" onClick={() => onRestore(t.id)}>
                  Restore
                </Button>
              </li>
            ))}
          </ul>
        </details>
      )}
    </section>
  )
}
