// Client-side redaction: contact details are replaced in the browser,
// so they never reach the backend or the model.

const RULES: [RegExp, string][] = [
  [/[\w.+-]+@[\w-]+(\.[\w-]+)+/g, '[EMAIL]'],
  [/\b(?:https?:\/\/|www\.)[^\s<>"']+/gi, '[URL]'],
  // 7+ digits, allowing a leading + and spaces, dots, dashes or brackets between them.
  [/(?<![\w])\+?\d(?:[\s().-]*\d){6,}(?![\w])/g, '[PHONE]'],
]

export interface RedactionResult {
  text: string
  count: number
}

export function redact(input: string): RedactionResult {
  let count = 0
  let text = input
  for (const [pattern, placeholder] of RULES) {
    text = text.replace(pattern, () => {
      count += 1
      return placeholder
    })
  }
  return { text, count }
}
