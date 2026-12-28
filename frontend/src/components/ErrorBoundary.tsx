import { Component, type ReactNode } from 'react'
import { Button } from '../widgets'

/** If a screen crashes, say so in plain words with a way back, instead of leaving a blank page. */
export class ErrorBoundary extends Component<{ children: ReactNode }, { broken: boolean }> {
  state = { broken: false }

  static getDerivedStateFromError() {
    return { broken: true }
  }

  render() {
    if (!this.state.broken) return this.props.children
    return (
      <main role="alert" className="mx-auto max-w-sm px-6 py-24 text-center">
        <h1 className="text-2xl font-semibold">Something went wrong</h1>
        <p className="mt-2 text-sm text-neutral-600">Your saved briefs are safe. Reload the page to carry on.</p>
        <Button variant="primary" className="mt-6" onClick={() => window.location.assign('/')}>
          Reload
        </Button>
      </main>
    )
  }
}
