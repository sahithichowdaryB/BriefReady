import type { Session } from '@supabase/supabase-js'
import { useMemo } from 'react'
import { buildTimeline } from '../lib/history'
import { BUNDLED_LAYOUT } from '../lib/layouts'
import { applyReplies, openFieldsOf } from '../lib/replies'
import { statusOf } from '../lib/status'
import type { ManagedTemplate } from '../lib/templates'
import { SAMPLE_ASK, SAMPLE_BRIEF, SAMPLE_REPLY, SAMPLE_REPLY_TEXT, SAMPLE_REQUEST, sampleView } from '../lib/tourSample'
import type { ReplyAnswer } from '../types/brief'
import type { Page } from './Sidebar'
import { AppShell } from './AppShell'
import { BriefBar } from './BriefBar'
import { BriefView } from './BriefView'
import { ClarificationEmail } from './ClarificationEmail'
import { ExportBar } from './ExportBar'
import { HistoryPanel } from './HistoryPanel'
import { PasteInput } from './PasteInput'
import { QuestionList } from './QuestionList'
import { ReplyPanel } from './ReplyPanel'
import { SourceText } from './SourceText'
import { StatusChip } from './StatusChip'
import { StatusSummary } from './StatusSummary'
import { TemplatesPage } from './TemplatesPage'

/** How far through the sample the tour has got: it decides what the demo Brief page shows. */
export type Stage = 'paste' | 'briefed' | 'asked' | 'applied'

const noop = () => {}

const DEMO_TEMPLATES: ManagedTemplate[] = [
  { id: 'web_application', rowId: 'demo-1', canDelete: true, name: 'Web application', description: 'Members areas, portals and internal tools.', fields: SAMPLE_BRIEF.items.slice(0, 5).map((i) => ({ id: i.field, label: i.field_label, description: 'What the client has said about this.', default_priority: i.priority, question: i.question ?? '' })) },
  { id: 'general', rowId: 'demo-2', canDelete: false, name: 'General project', description: 'Used whenever no other template fits.', fields: SAMPLE_BRIEF.items.slice(5, 9).map((i) => ({ id: i.field, label: i.field_label, description: 'What the client has said about this.', default_priority: i.priority, question: i.question ?? '' })) },
]

/** Stands in for the model: finds the two answers the sample reply holds, after a short pause. */
const findSampleAnswers = async (): Promise<ReplyAnswer[]> => {
  await new Promise((resolve) => setTimeout(resolve, 900))
  return SAMPLE_REPLY.answers
}

function DemoBrief({ stage, loading, onBrief }: { stage: Stage; loading: boolean; onBrief: () => void }) {
  const replied = stage === 'applied'
  const asked = stage === 'asked' || stage === 'applied'
  const replies = replied ? [SAMPLE_REPLY] : []
  const view = useMemo(() => sampleView(replied), [replied])
  const status = statusOf(view.completeness, asked ? [SAMPLE_ASK] : [], replies)
  const timeline = useMemo(
    () => buildTimeline({ analysis: SAMPLE_BRIEF, current: applyReplies(SAMPLE_BRIEF, replies), replies, asks: asked ? [SAMPLE_ASK] : [], edits: {} }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [replied, asked],
  )

  if (stage === 'paste') {
    return (
      <div className="page-in">
        <h2 className="page-title mb-8">Brief</h2>
        <PasteInput templates={[]} loading={loading} onAnalyse={onBrief} initialText={SAMPLE_REQUEST} />
      </div>
    )
  }

  return (
    <div className="page-in">
      <BriefBar title="Member database upgrade" progress={view.completeness} status={status} savedAt={null} onNew={noop} dirty={false} saving={false} message={null} onSave={noop} />
      <div className="mt-6">
        <ExportBar view={view} sourceText={SAMPLE_REQUEST} layouts={[BUNDLED_LAYOUT]} author={null} />
      </div>
      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <div className="space-y-6">
          <SourceText text={SAMPLE_REQUEST} items={view.items} conflicts={[]} vague={[]} selectedField={null} selectedConflict={null} selectedVague={null} onSelect={noop} onSelectConflict={noop} onSelectVague={noop} />
          <QuestionList items={view.items} conflicts={[]} vague={[]} />
          <ClarificationEmail brief={view} />
        </div>
        <div className="space-y-6">
          {/* A fresh panel once the reply is applied, but the same one while it is being read, so its answers stay on screen. */}
          <ReplyPanel
            key={replied ? 'after' : 'before'}
            templateId={view.template_id}
            openFields={openFieldsOf(view.items)}
            labelOf={(field) => view.items.find((i) => i.field === field)?.field_label ?? field}
            replies={replies}
            onApply={noop}
            onRemove={noop}
            onChangeDate={noop}
            initialText={SAMPLE_REPLY_TEXT}
            findAnswers={findSampleAnswers}
          />
          <BriefView brief={view} edits={{}} selectedField={null} onSelect={noop} onEdit={noop} />
        </div>
      </div>
      <div className="mt-6">
        <HistoryPanel timeline={timeline} askable={view.items.filter((i) => i.question).map((i) => ({ field: i.field, label: i.field_label }))} onAsk={noop} onRemoveAsk={noop} />
      </div>
    </div>
  )
}

function DemoSaved() {
  return (
    <div className="page-in">
      <h2 className="page-title mb-8">Saved briefs</h2>
      <div data-tour="saved-summary">
        <StatusSummary counts={{ total: 4, new: 1, waiting: 1, replied: 1, settled: 1 }} />
      </div>
      <ul className="card divide-y divide-neutral-100 overflow-hidden">
        {[
          ['Riverside Rowing Club', 'replied', 'Reply received', 'Client replied today. 7 still open.', '4 of 11 settled'],
          ['Wildflower Candles', 'waiting', 'Waiting for reply', 'You asked 3 days ago. 9 still open.', '2 of 11 settled'],
          ['Bell & Sons Plumbing', 'new', 'Not asked yet', '10 still open.', '1 of 11 settled'],
          ['Pop-up bakery', 'settled', 'All settled', 'All 11 decisions are settled.', '11 of 11 settled'],
        ].map(([title, kind, label, detail, progress]) => (
          <li key={title} className="px-5 py-4">
            <p className="font-medium">{title}</p>
            <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1">
              <StatusChip kind={kind as 'new' | 'waiting' | 'replied' | 'settled'} label={label} />
              <span className="text-xs text-neutral-600">{detail}</span>
            </div>
            <p className="mt-1.5 text-xs text-neutral-500">{progress}</p>
          </li>
        ))}
      </ul>
    </div>
  )
}

/**
 * A private copy of the app, on sample data, for the tour to point at. It is the app's own menu, header and
 * cards, so the tour shows the real thing, but it is locked (nothing in it can be clicked) and it is kept
 * entirely apart from the real app: nothing here can save, send or change anyone's work.
 */
export function TourDemo({ session, page, stage, briefing, onBrief }: { session: Session | null; page: Page; stage: Stage; briefing: boolean; onBrief: () => void }) {
  return (
    <div id="tour-demo" inert className="fixed inset-0 z-[60] overflow-y-auto bg-paper" aria-hidden="true">
      <AppShell page={page} session={session} onNavigate={noop} onTour={noop}>
        {page === 'brief' && <DemoBrief stage={stage} loading={briefing} onBrief={onBrief} />}
        {page === 'saved' && <DemoSaved />}
        {page === 'templates' && <TemplatesPage templates={DEMO_TEMPLATES} editable problem={null} loading={false} onChanged={async () => {}} />}
      </AppShell>
    </div>
  )
}
