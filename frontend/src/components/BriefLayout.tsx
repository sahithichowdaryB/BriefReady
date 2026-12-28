import type { ReactNode } from 'react'

interface Props {
  source: ReactNode
  draft: ReactNode
  conflicts?: ReactNode
  questions: ReactNode
  email: ReactNode
  /** The page where the client can answer. */
  clientLink?: ReactNode
  /** Vague words, as wide as the page: beside the email they left a hole under it. */
  vague?: ReactNode
  /** The client's reply, and a later request from them. */
  followUps: ReactNode
  history: ReactNode
  exportBar: ReactNode
}

/**
 * The order of a brief's page, in one place (the product tour uses it too): what the client wrote beside
 * what it settles, then what to ask and send, then what happened since, and taking it away.
 */
export function BriefLayout({ source, draft, conflicts, questions, email, clientLink, vague, followUps, history, exportBar }: Props) {
  return (
    <div className="mt-6 space-y-6">
      <div className="grid gap-6 lg:grid-cols-2">
        {/* Stays in view beside a long brief, so a clicked item's words can be seen. */}
        <div className="min-w-0 lg:sticky lg:top-20 lg:max-h-[calc(100vh-6rem)] lg:self-start lg:overflow-y-auto lg:pb-2">{source}</div>
        <div className="min-w-0">{draft}</div>
      </div>
      {conflicts}
      {/* Two cards of one height, whichever has more in it. */}
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="min-w-0">{questions}</div>
        <div className="min-w-0">{email}</div>
      </div>
      {clientLink}
      {vague}
      {followUps}
      {history}
      {exportBar}
    </div>
  )
}
