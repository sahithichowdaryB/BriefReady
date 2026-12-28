import type { BriefExport } from './export.ts'
import { buildPdfData } from './pdfData.ts'

/** A made-up brief, so a layout can be previewed before there is a real one. */
export const SAMPLE_EXPORT: BriefExport = {
  title: 'Member database upgrade',
  objective: 'Replace the hand-updated Excel member list with an online system, ready before the AGM.',
  date: '20 December 2026',
  checklist: 'the Web application checklist',
  settled: 3,
  total: 11,
  conflicts: [
    {
      kind: 'Conflict',
      summary: 'A deadline is set, but the content it depends on is still undecided.',
      quotes: ['ready before our AGM on 14 March', 'I will sort out the text myself, but it might take me a while'],
      question: 'When can the content be ready, and does the date still hold?',
    },
  ],
  confirmed: [
    {
      label: 'Existing system', status: 'confirmed', priority: 'critical', addedByYou: false, edited: false,
      summary: 'Member details are kept in an Excel spreadsheet updated by hand.',
      quotes: ['an Excel spreadsheet that I update by hand'], answers: [], unsettled: null, question: null,
    },
    {
      label: 'Deadline', status: 'confirmed', priority: 'important', addedByYou: false, edited: false,
      summary: 'Ready before the AGM on 14 March.', quotes: ['ready before our AGM on 14 March'],
      answers: [{ on: '22 December 2026', quote: 'Yes, the AGM is the 14th, so that is the hard date' }], unsettled: null, question: null,
    },
    {
      label: 'Budget range', status: 'confirmed', priority: 'important', addedByYou: true, edited: true,
      summary: 'About 3000, agreed on the phone.', quotes: [], answers: [], unsettled: null, question: null,
    },
  ],
  needed: [
    {
      label: 'Project type', status: 'unclear', priority: 'critical', addedByYou: false, edited: false,
      summary: 'Wants to upgrade the spreadsheet to something online.', quotes: ['upgrade it to something online'],
      answers: [], unsettled: 'Not settled whether this is a website, a web app or a portal.',
      question: 'Should this be a website, a web app or a members portal?',
    },
  ],
  helpful: [
    {
      label: 'Hosting and domain', status: 'missing', priority: 'optional', addedByYou: false, edited: false,
      summary: null, quotes: [], answers: [], unsettled: null, question: 'Do you already have a domain name or hosting?',
    },
  ],
  notAsked: [],
  extras: [
    {
      on: '5 January 2027',
      kind: 'Beyond the agreement',
      summary: 'Wants a mobile app as well.',
      alters: null,
      quotes: ['could we also have an app for phones'],
    },
  ],
  vague: [
    {
      term: 'clean',
      kind: 'The look',
      quotes: ['clean and modern'],
      question: 'You described the look as “clean and modern”. Could you share a site you like?',
      coveredBy: null,
    },
  ],
  sourceText: 'We keep all our member details in an Excel spreadsheet that I update by hand.\nWe want to upgrade it to something online.',
}

export const SAMPLE_DATA = buildPdfData(SAMPLE_EXPORT, 'Alex Morgan')
