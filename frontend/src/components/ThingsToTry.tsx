import { Button } from '../widgets'
import { useTried, type Feature } from '../lib/tried'

const FEATURES: { id: Feature; label: string; needsBrief?: boolean }[] = [
  { id: 'analyse', label: 'Analyse a request' },
  { id: 'voice', label: 'Use a voice recording' },
  { id: 'quote', label: 'Trace an item to its quote', needsBrief: true },
  { id: 'refine', label: 'Reword the email', needsBrief: true },
  { id: 'ask', label: 'Record that you asked', needsBrief: true },
  { id: 'link', label: 'Let the client answer by link', needsBrief: true },
  { id: 'reply', label: "Apply a client's reply", needsBrief: true },
  { id: 'scope', label: 'Check a new request', needsBrief: true },
  { id: 'pdf', label: 'Save as PDF', needsBrief: true },
  { id: 'saved', label: 'Saved briefs' },
  { id: 'templates', label: 'Templates' },
]

/** The demo's list of everything there is to test. Each entry goes to the feature; the tick comes from using it. */
export function ThingsToTry({ hasBrief, onGo }: { hasBrief: boolean; onGo: (feature: Feature) => void }) {
  const done = useTried()
  const count = FEATURES.filter((f) => done.has(f.id)).length
  return (
    <section aria-label="Things to try" className="card mt-4 px-5 py-4">
      <h2 className="text-sm font-semibold">
        Things to try <span className="font-normal text-neutral-600">· {count} of {FEATURES.length} done</span>
      </h2>
      <p className="mt-0.5 text-xs text-neutral-600">
        {hasBrief ? 'Each button takes you to the feature. Samples are there to fill every box.' : 'Samples fill every box, so there is nothing to type. The rest unlock once you analyse a request.'}
      </p>
      <ul className="mt-3 flex flex-wrap gap-2">
        {FEATURES.map((f) => (
          <li key={f.id}>
            <Button size="sm" disabled={f.needsBrief && !hasBrief} onClick={() => onGo(f.id)}>
              {done.has(f.id) && (
                <span className="text-emerald-700">
                  ✓<span className="sr-only"> Done: </span>
                </span>
              )}
              {f.label}
            </Button>
          </li>
        ))}
      </ul>
    </section>
  )
}
