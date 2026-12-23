/**
 * Copy text to the clipboard. The modern API only works on secure pages (https or localhost), so on
 * anything else, and in browsers that refuse it, fall back to the older copy command.
 * Throws if neither works, so the caller can tell the user instead of claiming success.
 */
export async function copyText(text: string): Promise<void> {
  if (navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text)
      return
    } catch {
      // Refused (no permission, not focused, ...): try the fallback below.
    }
  }

  const box = document.createElement('textarea')
  box.value = text
  box.setAttribute('readonly', '')
  box.style.cssText = 'position:fixed;top:0;left:0;opacity:0;pointer-events:none'
  document.body.appendChild(box)
  box.select()
  try {
    if (!document.execCommand('copy')) throw new Error('Copying was blocked by the browser.')
  } finally {
    document.body.removeChild(box)
  }
}
