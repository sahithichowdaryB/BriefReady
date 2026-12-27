import type { Session } from '@supabase/supabase-js'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { AppShell } from './components/AppShell'
import { AuthPage } from './components/AuthPage'
import { BriefBar } from './components/BriefBar'
import { BriefView } from './components/BriefView'
import { ClarificationEmail } from './components/ClarificationEmail'
import { ConflictsPanel } from './components/ConflictsPanel'
import { HistoryPanel } from './components/HistoryPanel'
import { HowItWorks } from './components/HowItWorks'
import { ExportBar } from './components/ExportBar'
import { FeatureTour } from './components/FeatureTour'
import { BusyScreen } from './components/BusyScreen'
import { LogoMark } from './components/Logo'
import { ResetPasswordPage } from './components/ResetPasswordPage'
import { PasteInput } from './components/PasteInput'
import { ReplyPanel } from './components/ReplyPanel'
import { ScopePanel } from './components/ScopePanel'
import { QuestionList } from './components/QuestionList'
import { SaveBar } from './components/SaveBar'
import { SavedBriefs } from './components/SavedBriefs'
import type { Page } from './components/Sidebar'
import { SourceText } from './components/SourceText'
import { SupportPage } from './components/SupportPage'
import { TemplatesPage } from './components/TemplatesPage'
import { VagueTermsPanel } from './components/VagueTermsPanel'
import { analyze } from './lib/api'
import { loadBrief, saveBrief, seedWorkspace, titleFor, updateBrief, type NotStored, type SavedBrief } from './lib/briefs'
import { applyAsks } from './lib/asks'
import { useBusy } from './lib/useBusy'
import { applyDates, sentOnOf } from './lib/dates'
import { applyEdits, conflictKey, sentOnKey, vagueKey, type Edits, type ItemEdit, type ViewBrief } from './lib/edits'
import { buildTimeline } from './lib/history'
import { fetchLayouts, type Layout } from './lib/layouts'
import { redact } from './lib/redact'
import { SAMPLES } from './lib/samples'
import { applyReplies, openFieldsOf } from './lib/replies'
import { agreedOf, scopeChecksOf, scopeKey } from './lib/scope'
import { statusOf } from './lib/status'
import { SUPPORT } from './lib/support'
import { fetchTemplates, type ManagedTemplate, type TemplateLoad } from './lib/templates'
import { supabase } from './lib/supabase'
import { useRoute } from './lib/usePage'
import { useSession } from './lib/useSession'
import type { AnalyzeResponse, Ask, Reply, ScopeCheck } from './types/brief'

/** Where the brief on screen is stored: which saved row, for which account, with which edits. */
interface SavedState {
  id: string
  userId: string
  edits: string
  replies: string
  asked: string
  /** When it was last saved (an ISO time). */
  at: string
}

const NOT_STORED: Record<NotStored, { what: string; file: string }> = {
  replies: { what: 'the client replies', file: 'supabase/briefs_replies.sql' },
  asked: { what: 'the days you recorded asking', file: 'supabase/briefs_asked.sql' },
}

/** The brief itself was saved; this says what was left out and what to run so it can be kept next time. */
function partialSaveMessage(notStored: NotStored[]): string {
  const what = notStored.map((n) => NOT_STORED[n].what).join(' and ')
  const files = notStored.map((n) => NOT_STORED[n].file).join(' and ')
  return `The brief is saved, but ${what} could not be stored yet. Run ${files} in your Supabase SQL Editor, then press Save changes.`
}

/** A save message that matters must not sit out of sight at the top of a long page. */
function showSaveMessage() {
  setTimeout(() => document.getElementById('save-message')?.scrollIntoView({ block: 'center', behavior: 'smooth' }), 80)
}

/** The BriefReady screen itself. Only rendered for a signed-in user, and rebuilt for each user. */
function Workspace({ session }: { session: Session | null }) {
  const { page: requestedPage, briefId: addressBriefId, navigate } = useRoute()
  // Saved briefs need an account: without one, those addresses show the home page.
  const page: Page = requestedPage === 'saved' && !session ? 'brief' : requestedPage
  const routeBriefId = session ? addressBriefId : null

  const demo = session?.user.is_anonymous === true
  // In the first render, not an effect: the Saved briefs page asks for its list before a parent effect would run.
  useState(() => session && seedWorkspace(session.user))

  // A new account is walked through the app once, on a sample. It can be replayed from the profile menu.
  const [tourOpen, setTourOpen] = useState(session?.user.user_metadata?.show_tour === true)
  const closeTour = () => {
    setTourOpen(false)
    if (session?.user.user_metadata?.show_tour) void supabase?.auth.updateUser({ data: { show_tour: false } })
  }

  const [templates, setTemplates] = useState<ManagedTemplate[]>([])
  const [templatesEditable, setTemplatesEditable] = useState(false)
  const [templatesLoaded, setTemplatesLoaded] = useState(false)
  const [templatesProblem, setTemplatesProblem] = useState<string | null>(null)
  const [layouts, setLayouts] = useState<Layout[]>([])
  const [sourceText, setSourceText] = useState('')
  const [brief, setBrief] = useState<AnalyzeResponse | null>(null)
  const [analysisId, setAnalysisId] = useState(0)
  const [newKey, setNewKey] = useState(0)
  const [edits, setEdits] = useState<Edits>({})
  const [replies, setReplies] = useState<Reply[]>([])
  const [asked, setAsked] = useState<Ask[]>([])
  const [selectedField, setSelectedField] = useState<string | null>(null)
  const [selectedConflict, setSelectedConflict] = useState<string | null>(null)
  const [selectedVague, setSelectedVague] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [failedId, setFailedId] = useState<string | null>(null)

  const userId = session?.user.id
  const fullName = session?.user.user_metadata?.full_name
  const author = typeof fullName === 'string' && fullName.trim() ? fullName.trim() : null
  const [saved, setSaved] = useState<SavedState | null>(null)
  const [saving, setSaving] = useState(false)
  const [saveMessage, setSaveMessage] = useState<string | null>(null)

  // A brief saved by one account never counts as saved for another (or for nobody).
  const savedId = saved && saved.userId === userId ? saved.id : null
  const unsaved =
    savedId !== null &&
    (JSON.stringify(edits) !== saved?.edits ||
      JSON.stringify(replies) !== saved?.replies ||
      JSON.stringify(asked) !== saved?.asked)

  // The address and the brief on screen must agree: /brief/<id> shows that saved brief, / shows a new one.
  const opening = routeBriefId !== null && routeBriefId !== savedId && failedId !== routeBriefId
  useBusy(loading, 'Analysing your request. This usually takes 5 to 20 seconds.', true)
  useBusy(saving, 'Saving your brief…')
  useBusy(opening, 'Opening your saved brief…', true)
  const showBrief = routeBriefId === null ? savedId === null : routeBriefId === savedId

  const showTemplates = useCallback((loaded: TemplateLoad) => {
    setTemplates(loaded.templates)
    setTemplatesEditable(loaded.editable)
    setTemplatesProblem(loaded.problem)
  }, [])

  // After the user adds, changes or deletes a template.
  const reloadTemplates = async () => showTemplates(await fetchTemplates())

  useEffect(() => {
    fetchTemplates()
      .then(showTemplates)
      .catch(() => setError('Could not reach the BriefReady API.'))
      .finally(() => setTemplatesLoaded(true))
  }, [showTemplates])

  const showLoaded = useCallback((loaded: SavedBrief, owner: string) => {
    setBrief(loaded.analysis)
    setSourceText(loaded.source_text)
    setEdits(loaded.edits)
    setReplies(loaded.replies)
    setAsked(loaded.asked)
    setSaved({
      id: loaded.id,
      userId: owner,
      edits: JSON.stringify(loaded.edits),
      replies: JSON.stringify(loaded.replies),
      asked: JSON.stringify(loaded.asked),
      at: loaded.updated_at,
    })
    setAnalysisId((n) => n + 1)
    setSelectedField(null)
    setSelectedConflict(null)
    setSelectedVague(null)
    setSaveMessage(null)
    setError(null)
  }, [])

  // Opening /brief/<id> (a refresh, a bookmark, the list, the back button) loads that brief.
  useEffect(() => {
    if (!routeBriefId || !userId || routeBriefId === savedId) return
    let current = true
    loadBrief(routeBriefId)
      .then((loaded) => current && showLoaded(loaded, userId))
      .catch((e) => {
        if (!current) return
        setFailedId(routeBriefId)
        setError(e instanceof Error ? e.message : 'Could not open this brief.')
        navigate('brief', null, true)
      })
    return () => {
      current = false
    }
  }, [routeBriefId, userId, savedId, showLoaded, navigate])

  // The PDF layouts: the built-in one, plus any saved earlier.
  useEffect(() => {
    fetchLayouts().then(setLayouts)
  }, [])

  // What "tomorrow" and "by Friday" are counted from: the day the message was sent, which the user can correct.
  const sentOn = brief ? sentOnOf(brief, edits) : ''

  // The analysis, then what was asked, the client's replies and any relative day worked out from the message date, then the user's own edits (which have the last word).
  const view = useMemo(
    () => (brief ? applyEdits(applyDates(applyReplies(applyAsks(brief, asked), replies), sentOn), edits, templates) : null),
    [brief, asked, replies, sentOn, edits, templates],
  )

  // The brief's story, built only from what has been kept.
  const timeline = useMemo(
    () => (brief ? buildTimeline({ analysis: brief, current: applyDates(applyReplies(brief, replies), sentOn), replies, asks: asked, edits }) : []),
    [brief, replies, asked, edits, sentOn],
  )

  // A saved brief is worked on, not started: the paste box gives way to a bar that says where it stands.
  const savedMode = view !== null && showBrief && savedId !== null
  const liveStatus = view ? statusOf(view.completeness, asked, replies) : null

  // Where the client's reply is pasted. The main thing to do on a saved brief, so it sits at the top of the right column there.
  const replyPanel = (v: ViewBrief) => (
    <ReplyPanel
      templateId={v.template_id}
      openFields={openFieldsOf(v.items)}
      labelOf={(field) => v.items.find((i) => i.field === field)?.field_label ?? field}
      replies={replies}
      onApply={(reply) => setReplies((current) => [...current, reply])}
      onRemove={(id) => setReplies((current) => current.filter((r) => r.id !== id))}
      onChangeDate={(id, day) => setReplies((current) => current.map((r) => (r.id === id ? { ...r, received_on: day } : r)))}
    />
  )

  // Later messages from the client, checked against what was agreed. Kept in the brief's edits, so no database change is needed.
  const scopePanel = (v: ViewBrief) => (
    <ScopePanel
      templateId={v.template_id}
      agreed={agreedOf(v.items)}
      labelOf={(field) => v.items.find((i) => i.field === field)?.field_label ?? field}
      checks={scopeChecksOf(edits)}
      onKeep={(check: ScopeCheck) => handleEdit(scopeKey(check.id), { scope: check })}
      onRemove={(id) => handleEdit(scopeKey(id), null)}
    />
  )

  const handleEdit = (field: string, edit: ItemEdit | null) =>
    setEdits((current) => {
      const { [field]: _removed, ...rest } = current
      // Stamped with the time of the change, so the History can say when the user decided it.
      return edit ? { ...rest, [field]: { ...edit, at: new Date().toISOString() } } : rest
    })

  const startNew = () => {
    const unsavedWork = brief !== null && (savedId === null || unsaved)
    if (unsavedWork && !window.confirm('This brief has changes you have not saved. Start a new one anyway?')) return
    setBrief(null)
    setSourceText('')
    setEdits({})
    setReplies([])
    setAsked([])
    setSaved(null)
    setSaveMessage(null)
    setError(null)
    setSelectedField(null)
    setSelectedConflict(null)
    setSelectedVague(null)
    setNewKey((n) => n + 1) // empties the paste box
    navigate('brief', null)
  }

  const handleSave = async () => {
    if (!brief || !userId) return
    setSaving(true)
    setSaveMessage(null)
    try {
      let id = savedId
      let notStored: NotStored[]
      const kept = { edits, replies, asked }
      if (id) ({ notStored } = await updateBrief(id, kept, { replies: (saved?.replies ?? '[]') !== '[]', asked: (saved?.asked ?? '[]') !== '[]' }))
      else ({ id, notStored } = await saveBrief(brief, sourceText, kept))
      // What the database could not keep stays marked as unsaved, so "Save changes" is still there for it.
      setSaved({
        id,
        userId,
        edits: JSON.stringify(edits),
        replies: notStored.includes('replies') ? (saved?.replies ?? '[]') : JSON.stringify(replies),
        asked: notStored.includes('asked') ? (saved?.asked ?? '[]') : JSON.stringify(asked),
        at: new Date().toISOString(),
      })
      navigate('brief', id, true) // the address now names this brief, so a refresh keeps it
      if (notStored.length > 0) {
        setSaveMessage(partialSaveMessage(notStored))
        showSaveMessage()
      }
    } catch (e) {
      setSaveMessage(e instanceof Error ? e.message : 'Could not save.')
      showSaveMessage()
    } finally {
      setSaving(false)
    }
  }

  // The address does the opening (see the effect above), so the list only has to go there.
  const handleOpen = (id: string) => navigate('brief', id)

  // Every analysis is kept as soon as it is made: there is no Save button to remember. If keeping it fails
  // (no connection, say), the analysis is still shown, with the reason and a Save brief button to try again.
  const keepAnalysis = async (analysis: AnalyzeResponse, text: string) => {
    if (!supabase || !userId) return
    try {
      const { id } = await saveBrief(analysis, text, { edits: {}, replies: [], asked: [] })
      setSaved({ id, userId, edits: '{}', replies: '[]', asked: '[]', at: new Date().toISOString() })
      navigate('brief', id, true) // the address now names this brief, so a refresh keeps it
    } catch (e) {
      setSaveMessage(`The request was analysed but could not be saved: ${e instanceof Error ? e.message : 'unknown error'}. Press Save brief to try again.`)
    }
  }

  const handleAnalyse = async (raw: string, templateId: string) => {
    // A saved brief you left open (but not on screen) is about to be replaced.
    if (savedId !== null && unsaved && !window.confirm('The saved brief you had open has changes you have not saved. Analyse a new request anyway?')) return
    const { text } = redact(raw)
    setLoading(true)
    setError(null)
    setSelectedField(null)
    setSelectedConflict(null)
    setSelectedVague(null)
    try {
      const analysis = await analyze(text, templateId)
      setBrief(analysis)
      setAnalysisId((n) => n + 1) // a new analysis starts a fresh email draft
      setEdits({}) // and drops edits made to the previous one
      setReplies([]) // and the replies to it
      setAsked([]) // and the record of asking
      setSourceText(text) // evidence offsets index into the redacted text
      setSaved(null)
      setSaveMessage(null)
      window.scrollTo({ top: 0 }) // the result starts at the top of the page
      navigate('brief', null) // so its address is no longer the saved brief it replaced
      await keepAnalysis(analysis, text)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Something went wrong.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <AppShell
      // A saved brief belongs to Saved briefs, so that is what the menu shows while one is open.
      page={page === 'brief' && routeBriefId !== null ? 'saved' : page}
      session={session}
      onTour={() => setTourOpen(true)}
      // The Brief page is only for new requests: with a saved brief open, it closes that brief (asking first
      // if it has unsaved changes) and gives you an empty box. A new analysis you have not saved yet stays put.
      onNavigate={(next) => (next === 'brief' && savedId !== null ? startNew() : navigate(next, null))}
    >
      {/* Kept mounted (just hidden) so a half-pasted request survives a visit to another page. */}
      <div className={page === 'brief' ? 'page-in' : 'hidden'}>
        {/* Hidden, not removed, when a saved brief is open, so a half-pasted request is not lost. */}
        <div className={savedMode ? 'hidden' : ''}>
          <h2 className="page-title mb-8">Brief</h2>

          <PasteInput key={newKey} templates={templates} loading={loading} onAnalyse={handleAnalyse} samples={demo ? SAMPLES : undefined} voice />

          <div className="mt-6">
            <HowItWorks />
          </div>
        </div>

        {savedMode && view && liveStatus && (
          <BriefBar
            title={titleFor(view)}
            progress={view.completeness}
            status={liveStatus}
            savedAt={saved?.at ?? null}
            onNew={startNew}
            dirty={unsaved}
            saving={saving}
            message={unsaved ? saveMessage : null}
            onSave={handleSave}
          />
        )}

        {error && (
          <p role="alert" className="mt-4 border-l-2 border-ink bg-white px-4 py-3 text-sm shadow-sm">
            {error}
          </p>
        )}

        {view && showBrief && (
          <>
            <div className="mt-6">
              <ConflictsPanel
                conflicts={view.contradictions}
                selectedId={selectedConflict}
                onSelect={setSelectedConflict}
                onDismiss={(id) => handleEdit(conflictKey(id), { dismissed: true })}
                onRestore={(id) => handleEdit(conflictKey(id), null)}
              />
            </div>
            <div className="mt-6 flex flex-col gap-4">
              {supabase && savedId === null && saveMessage !== null && (
                <SaveBar saved={savedId !== null} dirty={unsaved} saving={saving} message={saveMessage} onSave={handleSave} />
              )}
              <ExportBar view={view} sourceText={sourceText} layouts={layouts} author={author} />
            </div>
            <div className="mt-6 grid gap-6 lg:grid-cols-2">
              <div className="stagger space-y-6">
                <SourceText
                  text={sourceText}
                  items={view.items}
                  conflicts={view.contradictions.filter((c) => !c.dismissed)}
                  vague={view.vagueTerms.filter((v) => !v.dismissed)}
                  selectedField={selectedField}
                  selectedConflict={selectedConflict}
                  selectedVague={selectedVague}
                  onSelect={setSelectedField}
                  onSelectConflict={setSelectedConflict}
                  onSelectVague={setSelectedVague}
                />
                <QuestionList items={view.items} conflicts={view.contradictions} vague={view.vagueTerms} />
                <ClarificationEmail key={analysisId} brief={view} />
                {!savedMode && replyPanel(view)}
              </div>
              <div className="stagger space-y-6">
                {savedMode && replyPanel(view)}
                {savedMode && scopePanel(view)}
                <BriefView
                  brief={view}
                  edits={edits}
                  selectedField={selectedField}
                  onSelect={setSelectedField}
                  onEdit={handleEdit}
                />
                <VagueTermsPanel
                  terms={view.vagueTerms}
                  items={view.items}
                  selectedId={selectedVague}
                  onSelect={setSelectedVague}
                  onDismiss={(id) => handleEdit(vagueKey(id), { dismissed: true })}
                  onRestore={(id) => handleEdit(vagueKey(id), null)}
                  sentOn={sentOn}
                  onSentOn={(day) => handleEdit(sentOnKey, { day })}
                />
              </div>
            </div>

            <div className="mt-6">
              <HistoryPanel
                timeline={timeline}
                askable={view.items.filter((i) => i.question).map((i) => ({ field: i.field, label: i.field_label }))}
                onAsk={(ask) => setAsked((current) => [...current, ask])}
                onRemoveAsk={(id) => setAsked((current) => current.filter((a) => a.id !== id))}
              />
            </div>
          </>
        )}
      </div>

      {page === 'saved' && session && (
        <SavedBriefs
          currentId={savedId}
          onOpen={handleOpen}
          onDeleted={(id) => {
            if (id === savedId) {
              setSaved(null)
              setBrief(null)
            }
          }}
          onNew={startNew}
        />
      )}

      {page === 'templates' && (
        <TemplatesPage
          templates={templates}
          editable={templatesEditable}
          problem={templatesProblem}
          loading={!templatesLoaded}
          onChanged={reloadTemplates}
        />
      )}

      {page === 'support' && <SupportPage support={SUPPORT} />}

      {tourOpen && <FeatureTour session={session} onClose={closeTour} />}
    </AppShell>
  )
}

export default function App() {
  const { session, ready, recovering, finishRecovery } = useSession()
  const [resetDone, setResetDone] = useState(false)

  // Without Supabase configured there is no login: the app just opens.
  if (!supabase) return <Workspace session={null} />

  if (!ready) {
    return (
      <div className="flex min-h-screen items-center justify-center" role="status" aria-label="Loading">
        <div className="animate-pulse">
          <LogoMark size={44} />
        </div>
      </div>
    )
  }

  if (!session) {
    return (
      <>
        <AuthPage />
        <BusyScreen area="window" />
      </>
    )
  }

  // Someone who opened a reset link, or chose "Change password", picks a new password first.
  // A demo visitor has no password to change.
  if (!resetDone && !session.user.is_anonymous && (recovering || window.location.pathname === '/reset-password')) {
    return (
      <>
        <ResetPasswordPage
          fromEmailLink={recovering}
          onDone={() => {
            window.history.replaceState(null, '', '/')
            finishRecovery()
            setResetDone(true)
          }}
        />
        <BusyScreen area="window" />
      </>
    )
  }

  // The key rebuilds the screen for each user, so nothing from one account can show in another.
  return <Workspace key={session.user.id} session={session} />
}
