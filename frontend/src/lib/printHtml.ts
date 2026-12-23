import { FRAME_SANDBOX } from './pdfRender'

/**
 * Print a finished page (see renderLayout) using the browser's print dialog, where "Save as PDF" is
 * an option. The page goes in a hidden frame with scripting switched off, so it can be printed
 * without the rest of the app and without anything in it being able to run.
 */
export function printHtml(page: string, title: string): void {
  const frame = document.createElement('iframe')
  frame.setAttribute('sandbox', FRAME_SANDBOX)
  frame.setAttribute('aria-hidden', 'true')
  frame.tabIndex = -1
  frame.title = title
  frame.style.cssText = 'position:fixed;left:-10000px;top:0;width:210mm;height:297mm;border:0'

  // The browser suggests the page title as the file name, so give it a good one while printing.
  const previousTitle = document.title
  document.title = title

  let finished = false
  const finish = () => {
    if (finished) return
    finished = true
    document.title = previousTitle
    frame.remove()
  }

  frame.onload = () => {
    const win = frame.contentWindow
    if (!win) return finish()
    win.addEventListener('afterprint', finish, { once: true })
    win.focus()
    win.print()
  }
  // Safari returns from print() before the dialog is done, so the frame is kept until afterprint,
  // and only cleared on a timer as a last resort.
  setTimeout(finish, 5 * 60 * 1000)

  frame.srcdoc = page
  document.body.appendChild(frame)
}
