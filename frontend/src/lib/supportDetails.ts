/** What people can be told about how to reach support. Every part is optional, and anything malformed is dropped. */
export interface Support {
  email: string | null
  phone: string | null
  hours: string | null
  url: string | null
}

export interface RawSupport {
  email?: string
  phone?: string
  hours?: string
  url?: string
}

const text = (value: string | undefined, max: number): string | null => {
  const v = (value ?? '').replace(/\s+/g, ' ').trim()
  return v && v.length <= max ? v : null
}

/** Cleans the values taken from the .env file. A web link must be http or https, so nothing can run code. */
export function cleanSupport(raw: RawSupport): Support {
  const email = text(raw.email, 120)
  const phone = text(raw.phone, 30)
  const url = text(raw.url, 300)

  let link: string | null = null
  if (url) {
    try {
      const parsed = new URL(url)
      if (parsed.protocol === 'https:' || parsed.protocol === 'http:') link = parsed.href
    } catch {
      link = null
    }
  }

  return {
    email: email && /^[^\s@<>"']+@[^\s@<>"']+\.[^\s@<>"']+$/.test(email) ? email : null,
    phone: phone && /^[+\d(][\d\s().-]*$/.test(phone) && phone.replace(/\D/g, '').length >= 5 ? phone : null,
    hours: text(raw.hours, 120),
    url: link,
  }
}

/** A link that dials the number (only digits and a leading +). */
export const telHref = (phone: string) => `tel:${phone.replace(/[^\d+]/g, '')}`

export const hasSupport = (s: Support) => Boolean(s.email || s.phone || s.hours || s.url)
