import type { AnalyzeResponse, Ask, BriefItem, Evidence, Label, Priority, Reply, ReplyAnswer } from '../types/brief'
import { applyEdits, type ViewBrief } from './edits.ts'
import { applyReplies, todayDay } from './replies.ts'

/**
 * A made-up request, analysis and reply for the product tour. Nothing here comes from the model or the
 * database: the tour runs entirely on this, so it can never spend a credit or touch anyone's real briefs.
 */
export const SAMPLE_REQUEST = `Hi,

We're Riverside Rowing Club. We keep all our member details in an Excel spreadsheet that I update by hand, about 400 members including juniors.

We want to upgrade it to something online so it's easier to manage. We're a small club so it can't be too expensive.

Thanks,
Margaret`

export const SAMPLE_REPLY_TEXT = `Thanks for the questions! It should be a members portal. The budget is about 3000 euros.

Best,
Margaret`

/** The span of `quote` in `text`, found by looking for it, so the offsets can never drift from the words. */
function span(text: string, quote: string): Evidence {
  const start = text.indexOf(quote)
  if (start < 0) throw new Error(`The tour sample is out of step: “${quote}” is not in its text.`)
  return { quote, start, end: start + quote.length, score: 100 }
}

const NOW = new Date().toISOString()

function item(
  field: string,
  field_label: string,
  label: Label,
  priority: Priority,
  question: string | null,
  extra: { summary?: string; quote?: string; ambiguity?: string } = {},
): BriefItem {
  const evidence = extra.quote ? [span(SAMPLE_REQUEST, extra.quote)] : []
  return {
    field,
    field_label,
    label,
    summary: extra.summary ?? null,
    evidence,
    ambiguity: extra.ambiguity ?? null,
    question,
    priority,
    settled_at: label === 'confirmed' ? NOW : null,
    history: [{ at: NOW, kind: 'found', source: 'initial request', evidence: evidence[0] ?? null }],
  }
}

const ITEMS: BriefItem[] = [
  item('project_type', 'Project type', 'unclear', 'critical', 'You mentioned upgrading to something online. Should this be a website, a web app or a members portal?', {
    summary: 'Wants something online.',
    quote: 'upgrade it to something online',
    ambiguity: 'Website, app or portal?',
  }),
  item('core_features', 'Core features', 'missing', 'critical', 'What are the main things people should be able to do with it?'),
  item('content_supplier', 'Who supplies content', 'missing', 'critical', 'Who on your side will supply the content and data, and by when?'),
  item('definition_of_done', 'Definition of done', 'missing', 'important', 'How will we know the project is finished? What has to be working on handover day?'),
  item('deadline', 'Deadline', 'missing', 'important', 'Is there a date or event this needs to be ready for?'),
  item('budget', 'Budget range', 'unclear', 'important', "You said it can't be too expensive. Do you have a budget range in mind?", {
    summary: 'Wants it cheap.',
    quote: "it can't be too expensive",
    ambiguity: 'No amount given.',
  }),
  item('existing_system', 'Existing system', 'confirmed', 'critical', null, {
    summary: 'Member details are kept in Excel.',
    quote: 'an Excel spreadsheet that I update by hand',
  }),
  item('record_volume', 'Record volume', 'confirmed', 'important', null, {
    summary: 'About 400 members.',
    quote: 'about 400 members including juniors',
  }),
  item('user_roles', 'User roles', 'missing', 'important', 'Who will use it, and should different people be able to do different things?'),
  item('hosting', 'Hosting and domain', 'missing', 'optional', 'Do you already have a domain name or hosting, or should we arrange them?'),
  item('maintenance', 'Maintenance', 'missing', 'optional', 'After launch, who will look after updates and fixes?'),
]

export const SAMPLE_BRIEF: AnalyzeResponse = {
  project_type: 'member database upgrade',
  objective: 'Replace the hand-updated Excel member list with an online system.',
  template_id: 'web_application',
  template_name: 'Web application',
  contradictions: [],
  vague_terms: [],
  client_name: 'Margaret',
  items: ITEMS,
  completeness: { settled: ITEMS.filter((i) => i.label === 'confirmed').length, total: ITEMS.length },
}

const daysAgo = (n: number) => {
  const d = new Date()
  d.setDate(d.getDate() - n)
  return todayDay(d)
}

/** The questions, sent two days ago. */
export const SAMPLE_ASK: Ask = {
  id: 'tour-ask',
  at: NOW,
  sent_on: daysAgo(2),
  fields: ITEMS.filter((i) => i.question).map((i) => i.field),
}

const answer = (field: string, summary: string, quote: string): ReplyAnswer => ({
  field,
  label: 'confirmed',
  summary,
  evidence: [span(SAMPLE_REPLY_TEXT, quote)],
  ambiguity: null,
  from: 'unclear',
})

/** What the client wrote back, with the two decisions it settles. */
export const SAMPLE_REPLY: Reply = {
  id: 'tour-reply',
  at: NOW,
  received_on: todayDay(),
  text: SAMPLE_REPLY_TEXT,
  answers: [
    answer('project_type', 'A members portal.', 'a members portal'),
    answer('budget', 'Around 3000 euros.', 'about 3000 euros'),
  ],
}

/** The sample brief as the app shows it: before the reply, or once the reply has been applied. */
export function sampleView(replied: boolean): ViewBrief {
  return applyEdits(replied ? applyReplies(SAMPLE_BRIEF, [SAMPLE_REPLY]) : SAMPLE_BRIEF, {}, [])
}
