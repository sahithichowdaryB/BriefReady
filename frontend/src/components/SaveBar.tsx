import { Button } from '../widgets'

interface Props {
  saved: boolean
  dirty: boolean
  saving: boolean
  message: string | null
  onSave: () => void
}

/** Shown only when keeping an analysis automatically failed: a way to try again, with the reason. */
export function SaveBar({ saved, dirty, saving, message, onSave }: Props) {
  const label = saving ? 'Saving…' : !saved ? 'Save brief' : dirty ? 'Save changes' : 'Saved'

  return (
    <div className="card flex flex-1 flex-wrap items-center gap-x-4 gap-y-2 px-5 py-3 text-sm">
      <Button variant="primary" onClick={onSave} disabled={saving || (saved && !dirty)}>
        {label}
      </Button>
      <span className="text-xs text-neutral-500">
        Saves the redacted request, the analysis and your edits. The original text never leaves your browser.
      </span>
      {message && (
        <p id="save-message" role="alert" className="w-full rounded-lg border border-ink bg-neutral-100 px-3 py-2 text-sm font-medium">
          {message}
        </p>
      )}
    </div>
  )
}
