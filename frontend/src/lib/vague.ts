import type { VagueCategory } from '../types/brief'

/** What each kind of vague word is about, in words a freelancer would use. */
export const CATEGORY_LABEL: Record<VagueCategory, string> = {
  time: 'When',
  date: 'A date to pin down',
  look: 'The look',
  ease: 'Ease of use',
  cost: 'Cost',
  scope: "What's included",
  quality: 'How good',
  hedge: 'Must-have or wish',
}
