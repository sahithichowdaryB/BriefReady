import { cleanSupport } from './supportDetails.ts'

/** The support details, filled in at build time from SUPPORT_EMAIL, SUPPORT_PHONE, SUPPORT_HOURS and SUPPORT_URL in .env. */
export const SUPPORT = cleanSupport({
  email: __SUPPORT_EMAIL__,
  phone: __SUPPORT_PHONE__,
  hours: __SUPPORT_HOURS__,
  url: __SUPPORT_URL__,
})
