import { useState } from 'react'
import { copyText } from './clipboard'

/** A Copy button's behaviour: copy, then show "Copied" (or "Copy failed") for two seconds. */
export function useCopy() {
  const [state, setState] = useState<'idle' | 'copied' | 'failed'>('idle')

  const copy = async (text: string) => {
    try {
      await copyText(text)
      setState('copied')
    } catch {
      setState('failed')
    }
    setTimeout(() => setState('idle'), 2000)
  }

  /** The button's text, given what it says when idle. */
  const label = (idle: string) => (state === 'copied' ? 'Copied' : state === 'failed' ? 'Copy failed' : idle)

  return { copy, label }
}
