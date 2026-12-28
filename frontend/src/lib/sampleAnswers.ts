import type { LinkQuestion } from '../types/brief'

/**
 * Made-up answers for trying the client's page in the demo, by decision. They fit any of the samples.
 * What the project is and does is left out on purpose: that differs for each, and a client may leave blanks.
 */
const ANSWERS: Record<string, string> = {
  budget: 'Our budget is 4,000 euros',
  deadline: 'It has to be live by 14 March 2027',
  content_supplier: 'I will write all the text and send the photos by 31 January 2027',
  definition_of_done: 'It is finished when everything is live and a test message reaches our inbox',
  site_goal: 'The main thing visitors should do is send us an enquiry',
  branding: 'Not sure yet, what do you suggest?',
  hosting: 'We already own the domain, please arrange the hosting',
  maintenance: 'Please look after it for us after launch',
  existing_system: 'We keep everything in one Excel file today',
  record_volume: 'About 400 records',
  user_roles: 'Three of us in the office, and we should all be able to do the same things',
  payments: 'Card and PayPal, and we do not have a payment provider yet',
  shipping: 'We deliver within Germany only, for a flat 5 euros',
  shop_platform: 'We would like to use Shopify',
}

/** The sample answers to these questions, by question id. Empty when none fits. */
export const sampleAnswersFor = (questions: LinkQuestion[]): Record<string, string> =>
  Object.fromEntries(questions.filter((q) => Object.hasOwn(ANSWERS, q.id)).map((q) => [q.id, ANSWERS[q.id]]))
