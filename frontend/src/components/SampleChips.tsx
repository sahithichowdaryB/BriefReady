import { Button } from '../widgets'
import type { SampleText } from '../lib/samples'

/** "Try a sample": one press fills the box, and the visitor then presses the real button. Only in the demo. */
export function SampleChips({ name, samples, current, onPick, disabled = false }: { name: string; samples: SampleText[]; current: string; onPick: (text: string) => void; disabled?: boolean }) {
  return (
    <div role="group" aria-label={name} className="flex flex-wrap items-center gap-2">
      <span className="text-xs text-neutral-600">Try a sample:</span>
      {samples.map((s) => (
        <Button key={s.label} size="sm" variant={current === s.text ? 'primary' : 'secondary'} aria-pressed={current === s.text} disabled={disabled} onClick={() => onPick(s.text)}>
          {s.label}
        </Button>
      ))}
    </div>
  )
}
