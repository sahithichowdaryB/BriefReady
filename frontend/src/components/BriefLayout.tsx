import type { ReactNode } from 'react'

interface Props {
  source: ReactNode
  draft: ReactNode
  conflicts?: ReactNode
  questions: ReactNode
  email: ReactNode
  /** The client's reply, and a later request from them. */
  followUps: ReactNode
  history: ReactNode
  exportBar: ReactNode
}

/**
 * The order of a brief's page, in one place (the product tour uses it too): what the client wrote beside
 * what it settles, then what to ask and send, then what happened since, and taking it away.
 */
export function BriefLayout({ source, draft, conflicts, questions, email, followUps, history, exportBar }: Props) {
  return (
    <div className="mt-6 space-y-6">
      <div className="grid gap-6 lg:grid-cols-2">
        {/* Stays in view beside a long brief, so a clicked item's words can be seen. */}
        <div className="min-w-0 lg:sticky lg:top-20 lg:max-h-[calc(100vh-6rem)] lg:self-start lg:overflow-y-auto">{source}</div>
        <div className="min-w-0">{draft}</div>
      </div>
      {conflicts}
      <div className="grid items-start gap-6 lg:grid-cols-2">
        <div className="min-w-0 space-y-6">{questions}</div>
        <div className="min-w-0">{email}</div>
      </div>
      <div className="grid items-start gap-6 lg:grid-cols-2">{followUps}</div>
      {history}
      {exportBar}
    </div>
  )
}
