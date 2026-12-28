import type { Session } from '@supabase/supabase-js'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { AppShell } from './components/AppShell'
import { Button } from './widgets'
import { AuthPage } from './components/AuthPage'
import { BriefBar } from './components/BriefBar'
import { BriefLayout } from './components/BriefLayout'
import { Collapsible } from './components/Collapsible'
import { AnswerPage } from './components/AnswerPage'
import { ClientLinkPanel } from './components/ClientLinkPanel'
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
import { ErrorBoundary } from './components/ErrorBoundary'
import { analyze, ApiError } from './lib/api'
import { loadBrief, saveBrief, seedWorkspace, titleFor, updateBrief, type NotStored, type SavedBrief } from './lib/briefs'
import { applyAsks } from './lib/asks'
import { answeredOn, answersOf, asideAnswers, linkQuestions, linkUrl, replyTextOf, stateOf, waitingAnswers } from './lib/clientLink'
import { topicOf } from './lib/email'
import { putAside } from './lib/links'
import { useClientLinks } from './lib/useClientLinks'
import { useBusy } from './lib/useBusy'
import { applyDates, sentOnOf } from './lib/dates'
import { applyEdits, conflictKey, sentOnKey, vagueKey, type Edits, type ItemEdit, type ViewBrief } from './lib/edits'
import { buildTimeline } from './lib/history'
import { fetchLayouts, type Layout } from './lib/layouts'
import { countProblems } from './lib/problems'
import { redact } from './lib/redact'
import { followUpsFor, preparedResult, REWORDINGS, sampleFor, SAMPLES } from './lib/samples'
import { tried, type Feature } from './lib/tried'
import { ThingsToTry } from './components/ThingsToTry'
import { applyReplies, openFieldsOf } from './lib/replies'
import { agreedOf, scopeChecksOf, scopeKey } from './lib/scope'
import { statusOf } from './lib/status'
import { SUPPORT } from './lib/support'
import { fetchTemplates, type ManagedTemplate, type TemplateLoad } from './lib/templates'
import { supabase } from './lib/supabase'
import { useRoute } from './lib/usePage'
import { useSession } from './lib/useSession'
import type { AnalyzeResponse, Ask, ClientLink, Reply, ScopeCheck } from './types/brief'

/** Where the brief on screen is stored: which saved row, for which account, with which edits. */
interface SavedState {
  id: string
  userId: string
  title: string
  edits: string
  replies: string
  asked: string
  /** When it was last saved (an ISO time). */
  at: string
}

const NOT_STORED: Record<NotStored, string> = {
  replies: 'the client replies',
  asked: 'the days you recorded asking',
}

/** The brief itself was saved; this says what was left out. The server log names the fix. */
function partialSaveMessage(notStored: NotStored[]): string {
  console.warn('Not stored (the database is out of date):', notStored.join(', '))
  return `The brief is saved, but ${notStored.map((n) => NOT_STORED[n]).join(' and ')} could not be stored just now. It will be lost if you reload the page.`
}

/** A link's answers, as the reply panel shows and matches them. */
const incomingOf = (link: ClientLink) => ({ linkId: link.id, day: answeredOn(link), answers: answersOf(link), ...replyTextOf(link) })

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
  const [fallbackReason, setFallbackReason] = useState<string | null>(null)

  const userId = session?.user.id
  const fullName = session?.user.user_metadata?.full_name
  const author = typeof fullName === 'string' && fullName.trim() ? fullName.trim() : null
  const [saved, setSaved] = useState<SavedState | null>(null)
  const [saving, setSaving] = useState<false | 'auto' | 'manual'>(false)
  // The changes a save last failed on: they wait for "Save changes" instead of being retried for ever.
  const [stuck, setStuck] = useState<string | null>(null)
  const [saveMessage, setSaveMessage] = useState<string | null>(null)

  // A brief saved by one account never counts as saved for another (or for nobody).
  const savedId = saved && saved.userId === userId ? saved.id : null
  // A brief just made here still belongs to New brief in the menu, until it is opened from Saved briefs.
  const [freshId, setFreshId] = useState<string | null>(null)
  const unsaved =
    savedId !== null &&
    (JSON.stringify(edits) !== saved?.edits ||
      JSON.stringify(replies) !== saved?.replies ||
      JSON.stringify(asked) !== saved?.asked)

  // The address and the brief on screen must agree: /brief/<id> shows that saved brief, / shows a new one.
  const opening = routeBriefId !== null && routeBriefId !== savedId && failedId !== routeBriefId
  useBusy(loading, 'Analysing your request. This usually takes 5 to 20 seconds.', true)
  useBusy(saving === 'manual', 'Saving your brief…')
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
      .catch(() => setError('BriefReady cannot reach its server just now. Reload the page to try again.'))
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
      title: loaded.title,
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
        setError(e instanceof Error ? e.message : 'This brief could not be opened.')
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
  // From what is stored, not what is on screen: the page and Saved briefs can never disagree.
  const clientLinks = useClientLinks(savedMode ? savedId : null)
  const waiting = waitingAnswers(clientLinks.links, replies)
  const liveStatus =
    view && saved
      ? statusOf(view.completeness, JSON.parse(saved.asked) as Ask[], JSON.parse(saved.replies) as Reply[], waiting.length ? answeredOn(waiting.at(-1)!) : null)
      : null
  const openLink = clientLinks.links.find((l) => stateOf(l) === 'open')

  // Where the client's reply is pasted. The main thing to do on a saved brief, so it sits at the top of the right column there.
  const replyPanel = (v: ViewBrief) => (
    <ReplyPanel
      inCard
      templateId={v.template_id}
      openFields={openFieldsOf(v.items)}
      labelOf={(field) => v.items.find((i) => i.field === field)?.field_label ?? field}
      replies={replies}
      onApply={(reply) => {
        setReplies((current) => [...current, reply])
        tried('reply')
      }}
      samples={demo ? followUpsFor(sourceText).replies : undefined}
      onRemove={(id) => setReplies((current) => current.filter((r) => r.id !== id))}
      incoming={waiting[0] ? incomingOf(waiting[0]) : null}
      aside={asideAnswers(clientLinks.links, replies).map(incomingOf)}
      onAside={async (linkId, away) => {
        await putAside(linkId, away)
        await clientLinks.reload()
      }}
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
      samples={demo ? followUpsFor(sourceText).messages : undefined}
    />
  )

  // A brief item's words, highlighted and brought into view (on a phone they are above the list).
  const showQuote = (field: string) => {
    setSelectedField(field)
    tried('quote')
    document.querySelector(`mark[data-fields~="${CSS.escape(field)}"]`)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
  }

  // The demo's "Things to try": go to the feature, opening its section if it is folded away.
  const goTo = (feature: Feature) => {
    if (feature === 'saved' || feature === 'templates') {
      tried(feature)
      navigate(feature, null)
      return
    }
    if (feature === 'analyse' || feature === 'voice') {
      if (savedId !== null) startNew()
      setTimeout(() => document.getElementById(feature === 'voice' ? 'sample-recording' : 'analyse')?.focus())
      return
    }
    const place = document.getElementById({ quote: 'draft', refine: 'email', ask: 'email', link: 'client-link', reply: 'reply', scope: 'scope', pdf: 'export' }[feature])
    if (feature === 'reply' || feature === 'scope') place?.querySelector<HTMLButtonElement>('button[aria-expanded="false"]')?.click()
    place?.scrollIntoView({ block: 'start' })
  }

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

  const changes = JSON.stringify([savedId, edits, replies, asked])

  const handleSave = async (how: 'auto' | 'manual' = 'manual') => {
    if (!brief || !userId || saving) return
    setSaving(how)
    setSaveMessage(null)
    try {
      let id = savedId
      let title = saved?.title ?? ''
      let notStored: NotStored[]
      const kept = { edits, replies, asked }
      if (id) ({ notStored } = await updateBrief(id, kept, { replies: (saved?.replies ?? '[]') !== '[]', asked: (saved?.asked ?? '[]') !== '[]' }))
      else ({ id, title, notStored } = await saveBrief(brief, sourceText, kept))
      const stored: SavedState = {
        id,
        userId,
        title,
        // What the database could not keep stays marked as unsaved, so "Save changes" is still there for it.
        edits: JSON.stringify(edits),
        replies: notStored.includes('replies') ? (saved?.replies ?? '[]') : JSON.stringify(replies),
        asked: notStored.includes('asked') ? (saved?.asked ?? '[]') : JSON.stringify(asked),
        at: new Date().toISOString(),
      }
      // Another brief may have been opened while this one was saving: leave that one alone.
      setSaved((now) => (now === null || now.id === stored.id ? stored : now))
      if (!savedId) setFreshId(id)
      if (!savedId) navigate('brief', id, true) // the address now names this brief, so a refresh keeps it
      if (notStored.length > 0) {
        setStuck(changes)
        setSaveMessage(partialSaveMessage(notStored))
        showSaveMessage()
      }
    } catch (e) {
      setStuck(changes)
      setSaveMessage(e instanceof Error ? e.message : 'Could not save.')
      showSaveMessage()
    } finally {
      setSaving(false)
    }
  }

  // Changes to a saved brief are stored as they are made, so a reload never loses them.
  useEffect(() => {
    if (!savedId || !unsaved || saving || stuck === changes) return
    const timer = setTimeout(() => void handleSave('auto'), 400)
    return () => clearTimeout(timer)
    // handleSave is new on every render; `changes` is what says there is something to save.
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [changes, savedId, unsaved, saving, stuck])

  useEffect(() => {
    if (!unsaved) return
    const warn = (e: BeforeUnloadEvent) => e.preventDefault()
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [unsaved])

  // The address does the opening (see the effect above), so the list only has to go there.
  const handleOpen = (id: string) => {
    setFreshId(null)
    navigate('brief', id)
  }

  // Every analysis is kept as soon as it is made: there is no Save button to remember. If keeping it fails
  // (no connection, say), the analysis is still shown, with the reason and a Save brief button to try again.
  const keepAnalysis = async (analysis: AnalyzeResponse, text: string) => {
    if (!supabase || !userId) return
    try {
      const { id, title } = await saveBrief(analysis, text, { edits: {}, replies: [], asked: [] })
      setSaved({ id, userId, title, edits: '{}', replies: '[]', asked: '[]', at: new Date().toISOString() })
      setFreshId(id)
      navigate('brief', id, true) // the address now names this brief, so a refresh keeps it
    } catch (e) {
      setSaveMessage(`The request was analysed. ${e instanceof Error ? e.message : 'It could not be saved.'} Press Save brief to try again.`)
    }
  }

  const handleAnalyse = async (raw: string, templateId: string) => {
    // A saved brief you left open (but not on screen) is about to be replaced.
    if (savedId !== null && unsaved && !window.confirm('The saved brief you had open has changes you have not saved. Analyse a new request anyway?')) return
    const { text } = redact(raw)
    setLoading(true)
    setError(null)
    setFallbackReason(null)
    setSelectedField(null)
    setSelectedConflict(null)
    setSelectedVague(null)

    const show = async (analysis: AnalyzeResponse) => {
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
    }

    try {
      await show(await analyze(text, templateId))
      tried('analyse')
    } catch (e) {
      const message = e instanceof Error ? e.message : 'Something went wrong.'
      // An unchanged sample has a result made earlier: show that, clearly labelled, rather than nothing.
      const sample = sampleFor(text)
      if (sample && !(e instanceof ApiError && e.status === 401)) {
        setFallbackReason(message)
        await show({ ...preparedResult(sample.id), prepared: 'fallback' })
      } else setError(message)
    } finally {
      setLoading(false)
    }
  }

  return (
    <AppShell
      // A brief opened from the list belongs to Saved briefs, so that is what the menu shows while it is open.
      page={page === 'brief' && routeBriefId !== null && routeBriefId !== freshId ? 'saved' : page}
      session={session}
      onTour={() => setTourOpen(true)}
      // The New brief page is only for new requests: with a saved brief open, it closes that brief (asking first
      // if it has unsaved changes) and gives you an empty box. A new analysis you have not saved yet stays put.
      onNavigate={(next) => (next === 'brief' && savedId !== null ? startNew() : navigate(next, null))}
    >
      {/* Kept mounted (just hidden) so a half-pasted request survives a visit to another page. */}
      <div className={page === 'brief' ? 'page-in' : 'hidden'}>
        {/* Hidden, not removed, when a saved brief is open, so a half-pasted request is not lost. */}
        <div className={savedMode ? 'hidden' : ''}>
          <h1 className="page-title mb-8">New brief</h1>

          <PasteInput key={newKey} templates={templates} loading={loading} onAnalyse={handleAnalyse} samples={demo ? SAMPLES : undefined} voice />

          {demo && <ThingsToTry hasBrief={false} onGo={goTo} />}

          <div className="mt-6">
            <HowItWorks />
          </div>
        </div>

        {savedMode && view && liveStatus && (
          <BriefBar
            title={saved?.title ?? titleFor(view)}
            progress={view.completeness}
            status={liveStatus}
            savedAt={saved?.at ?? null}
            onNew={startNew}
            dirty={unsaved && stuck === changes}
            saving={saving !== false}
            message={unsaved ? saveMessage : null}
            onSave={() => void handleSave()}
          />
        )}

        {view && showBrief && brief?.prepared && (
          /* Amber only when it stands in for a live analysis; the example brief is not a warning. */
          <div role="note" className={`mt-4 rounded-xl px-4 py-3 text-sm ${brief.prepared === 'fallback' ? 'border-2 border-amber-500 bg-amber-50 text-amber-950' : 'border border-neutral-300 bg-white text-neutral-700'}`}>
            {brief.prepared === 'fallback' ? (
              <>
                <strong>Prepared sample result, not a live analysis.</strong> {fallbackReason} What you see was made earlier from the same sample request.{' '}
                <Button variant="link-strong" onClick={() => void handleAnalyse(sourceText, '')}>
                  Try live again
                </Button>
              </>
            ) : (
              <>
                <strong>Example brief.</strong> It was added to your demo workspace so there is something to open. The client and the message are made up.
              </>
            )}
          </div>
        )}

        {error && (
          <p role="alert" className="mt-4 border-l-2 border-ink bg-white px-4 py-3 text-sm shadow-sm">
            {error}
          </p>
        )}

        {view && showBrief && (
          <>
            {demo && savedMode && <ThingsToTry hasBrief onGo={goTo} />}
            <p className="mt-4 flex flex-wrap gap-x-5 gap-y-2 text-sm empty:hidden">
              {view.contradictions.some((c) => !c.dismissed) && (
                <Button variant="link-strong" onClick={() => document.getElementById('conflicts')?.scrollIntoView({ block: 'start' })}>
                  See the {countProblems(view.contradictions.filter((c) => !c.dismissed))} in this request
                </Button>
              )}
              {view.items.some((i) => i.label !== 'confirmed') && (
                <Button variant="link-strong" onClick={() => document.getElementById('email')?.scrollIntoView({ block: 'start' })}>
                  Jump to the email to the client
                </Button>
              )}
            </p>
            {supabase && savedId === null && saveMessage !== null && (
              <div className="mt-4">
                <SaveBar saved={false} dirty={unsaved} saving={saving !== false} message={saveMessage} onSave={() => void handleSave()} />
              </div>
            )}
            <BriefLayout
              source={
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
              }
              draft={<div id="draft" className="scroll-mt-20"><BriefView brief={view} edits={edits} selectedField={selectedField} onSelect={showQuote} onEdit={handleEdit} /></div>}
              conflicts={
                <div id="conflicts" className="scroll-mt-20">
                  <ConflictsPanel
                    conflicts={view.contradictions}
                    selectedId={selectedConflict}
                    onSelect={setSelectedConflict}
                    onDismiss={(id) => handleEdit(conflictKey(id), { dismissed: true })}
                    onRestore={(id) => handleEdit(conflictKey(id), null)}
                  />
                </div>
              }
              questions={<QuestionList items={view.items} conflicts={view.contradictions} vague={view.vagueTerms} />}
              vague={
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
              }
              email={
                <div id="email" className="h-full scroll-mt-20">
                  <ClarificationEmail
                    key={analysisId}
                    brief={view}
                    asked={asked}
                    onAsk={(ask) => {
                      setAsked((current) => [...current, ask])
                      tried('ask')
                    }}
                    link={openLink ? linkUrl(window.location.origin, openLink.token) : null}
                    samples={demo ? REWORDINGS : undefined}
                  />
                </div>
              }
              clientLink={
                savedMode && savedId ? (
                  <ClientLinkPanel
                    key={savedId}
                    briefId={savedId}
                    topic={topicOf(view)}
                    questions={linkQuestions(view)}
                    links={clientLinks.links}
                    ready={clientLinks.ready}
                    problem={clientLinks.problem}
                    waiting={waiting.length > 0}
                    demo={demo}
                    onChanged={clientLinks.reload}
                    onMade={() => tried('link')}
                    onSeeAnswers={() => goTo('reply')}
                  />
                ) : undefined
              }
              followUps={
                <>
                  <Collapsible id="reply" key={`reply-${analysisId}`} title="Client's reply" hint="When they answer your questions, paste it here." defaultOpen={replies.length > 0} openFor={waiting[0]?.id ?? null}>
                    {replyPanel(view)}
                  </Collapsible>
                  {savedMode && (
                    <Collapsible id="scope" key={`scope-${analysisId}`} title="New request from the client" hint="Check a later message against what was agreed." defaultOpen={scopeChecksOf(edits).length > 0}>
                      {scopePanel(view)}
                    </Collapsible>
                  )}
                </>
              }
              history={<HistoryPanel timeline={timeline} onRemoveAsk={(id) => setAsked((current) => current.filter((a) => a.id !== id))} />}
              exportBar={<div id="export" className="scroll-mt-20"><ExportBar view={view} sourceText={sourceText} scopeChecks={scopeChecksOf(edits)} layouts={layouts} author={author} /></div>}
            />
          </>
        )}
      </div>

      {page === 'saved' && session && (
        <SavedBriefs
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
  return (
    <ErrorBoundary>
      {/* A client has no account, and one who happens to have a session still only sees the questions. */}
      {window.location.pathname.replace(/\/+$/, '') === '/answer' ? <AnswerPage /> : <Root />}
    </ErrorBoundary>
  )
}

function Root() {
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
