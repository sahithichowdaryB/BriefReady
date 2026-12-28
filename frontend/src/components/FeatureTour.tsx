import type { Session } from '@supabase/supabase-js'
import { useEffect, useRef, useState } from 'react'
import { Button } from '../widgets'
import { Icon } from './Icon'
import type { Page } from './Sidebar'
import { TourDemo, type Stage } from './TourDemo'

interface Step {
  id: string
  /** The `data-tour` marker of the element to point at. None: a card in the middle of the screen. */
  target?: string
  page: Page
  stage: Stage
  title: string
  text: string
  /** Which side of the element the tip prefers. */
  place?: 'top' | 'right' | 'bottom' | 'left'
  /** Something to do on that element: click it yourself, or press Next and it is done for you. */
  act?: { settle: number }
  /** If the element is not there on arriving (after Back), click this first to bring it back. */
  ensure?: string
}

const STEPS: Step[] = [
  { id: 'welcome', page: 'brief', stage: 'paste', title: 'Welcome to BriefReady', text: "Let me show you around, on a sample request. I'll point at the real buttons as we go. Nothing is saved or sent, and it doesn't use up any of your analyses." },
  { id: 'paste', target: 'paste-box', page: 'brief', stage: 'paste', title: "Paste the client's request", text: "Whatever the client sent goes here: an email, a WhatsApp thread, anything. I've put a sample request in for you." },
  { id: 'brief', target: 'brief-button', page: 'brief', stage: 'paste', act: { settle: 1500 }, title: 'Press Analyse', text: 'This reads the request and labels every requirement.' },
  { id: 'bar', target: 'brief-bar', page: 'brief', stage: 'briefed', title: 'Where the brief stands', text: "At a glance: how many decisions are settled, and what to do next. It's saved automatically, so there's no Save button to remember." },
  { id: 'words', target: 'source-text', page: 'brief', stage: 'briefed', title: 'Their own words, highlighted', text: 'Green is settled and amber is unclear. Every highlighted phrase is exactly what the client wrote, never a guess.' },
  { id: 'decisions', target: 'draft-brief', page: 'brief', stage: 'briefed', place: 'left', title: 'Every decision, labelled', text: 'Confirmed, Unclear or Missing, each traced to the words that settle it. Anything the client never mentioned is Missing.' },
  { id: 'questions', target: 'questions', page: 'brief', stage: 'briefed', title: 'The questions to send', text: 'Whatever is still unsettled becomes a question, most important first, ready to send as written.' },
  { id: 'email', target: 'email', page: 'brief', stage: 'briefed', title: 'A draft email, already written', text: 'Edit it, copy it, or open it in your mail app. BriefReady never sends anything itself.' },
  { id: 'pdf', target: 'export-pdf', page: 'brief', stage: 'briefed', title: 'Download the brief', text: 'Save as PDF gives you a clean copy to share or keep.' },
  { id: 'reply', target: 'reply-box', page: 'brief', stage: 'asked', title: 'When the client replies', text: "Paste their reply here. This one is made up, but it's how it works with a real one." },
  { id: 'find', target: 'find-answers', page: 'brief', stage: 'asked', act: { settle: 1700 }, title: 'Find the answers', text: 'BriefReady finds which unsettled decisions the reply answers, and shows you their exact words.' },
  { id: 'apply', target: 'apply-answers', page: 'brief', stage: 'asked', act: { settle: 900 }, ensure: 'find-answers', title: 'You decide what to apply', text: 'Here is what it found, each with the client\'s own words. Nothing changes until you apply it.' },
  { id: 'after', target: 'brief-bar', page: 'brief', stage: 'applied', title: 'And now…', text: 'Two decisions are settled (4 of 11), the question list is shorter, and the status reads Reply received. The history records the reply with its date. The original analysis is never overwritten.' },
  { id: 'nav-saved', target: 'nav-saved', page: 'brief', stage: 'applied', place: 'right', title: 'Saved briefs', text: 'Every brief is saved the moment you make it. This is where they all live.' },
  { id: 'saved', target: 'saved-summary', page: 'saved', stage: 'applied', title: 'Know what needs you next', text: 'The tiles count your briefs by status, and each brief shows its own: waiting for a reply, reply received, all settled.' },
  { id: 'nav-templates', target: 'nav-templates', page: 'saved', stage: 'applied', place: 'right', title: 'Templates', text: 'The checklists BriefReady measures each request against.' },
  { id: 'templates', target: 'template-card', page: 'templates', stage: 'applied', title: 'A checklist for each kind of project', text: 'A template lists the decisions a kind of project needs. Edit them, duplicate them or add your own.' },
  { id: 'profile', target: 'profile', page: 'templates', stage: 'applied', place: 'bottom', title: 'Replay this any time', text: 'Open your profile menu and choose Take the tour to see this again. That is everything. Over to you.' },
]

interface Rect {
  top: number
  left: number
  width: number
  height: number
}

const PAD = 8
const MARGIN = 14
const find = (target: string) => document.querySelector<HTMLElement>(`#tour-demo [data-tour="${target}"]`)
const visible = (el: HTMLElement | null): el is HTMLElement => !!el && el.getClientRects().length > 0

/** Where the element is on screen, followed frame by frame so the spotlight stays on it while the page scrolls or changes. */
function useTargetRect(target: string | undefined, key: number): Rect | null {
  const [rect, setRect] = useState<Rect | null>(null)
  useEffect(() => {
    if (!target) return
    let frame = 0
    let scrolled = false
    let stopped = false
    const began = performance.now()
    const tick = () => {
      if (stopped) return
      const el = find(target)
      if (visible(el)) {
        const r = el.getBoundingClientRect()
        // Bring it into view once, below the header; tall things are lined up at the top.
        if (!scrolled && !el.closest('aside, header')) {
          scrolled = true
          const scroller = document.getElementById('tour-demo')
          const wanted = r.height > window.innerHeight * 0.6 ? 90 : window.innerHeight * 0.2
          if (scroller && Math.abs(r.top - wanted) > 4) scroller.scrollBy({ top: r.top - wanted, behavior: 'smooth' })
        }
        const next = { top: r.top - PAD, left: r.left - PAD, width: r.width + PAD * 2, height: r.height + PAD * 2 }
        setRect((old) => (old && Math.abs(old.top - next.top) < 0.5 && Math.abs(old.left - next.left) < 0.5 && Math.abs(old.width - next.width) < 0.5 && Math.abs(old.height - next.height) < 0.5 ? old : next))
      } else if (performance.now() - began > 1800) {
        setRect(null) // not on this screen (a small phone, say): the tip sits in the middle instead
      }
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => {
      stopped = true
      cancelAnimationFrame(frame)
    }
  }, [target, key])
  return target ? rect : null
}

/** Puts the tip beside the spotlight, on the side with room, and never off screen. */
function placeTip(rect: Rect | null, tip: { w: number; h: number }, vw: number, vh: number, prefer?: Step['place']) {
  const center = { top: Math.max(MARGIN, (vh - tip.h) / 2), left: Math.max(MARGIN, (vw - tip.w) / 2) }
  if (!rect) return center
  const gap = 20
  const room = {
    bottom: vh - (rect.top + rect.height) - gap - MARGIN,
    top: rect.top - gap - MARGIN,
    right: vw - (rect.left + rect.width) - gap - MARGIN,
    left: rect.left - gap - MARGIN,
  }
  const fits = (s: 'top' | 'right' | 'bottom' | 'left') => (s === 'top' || s === 'bottom' ? room[s] >= tip.h : room[s] >= tip.w)
  const side = ([prefer, 'bottom', 'top', 'right', 'left'] as const).find((s) => s && fits(s))
  const clampX = (x: number) => Math.min(Math.max(MARGIN, x), vw - tip.w - MARGIN)
  const clampY = (y: number) => Math.min(Math.max(MARGIN, y), vh - tip.h - MARGIN)
  const midX = rect.left + rect.width / 2 - tip.w / 2
  const midY = rect.top + rect.height / 2 - tip.h / 2
  switch (side) {
    case 'bottom': return { top: rect.top + rect.height + gap, left: clampX(midX) }
    case 'top': return { top: rect.top - tip.h - gap, left: clampX(midX) }
    case 'right': return { top: clampY(midY), left: rect.left + rect.width + gap }
    case 'left': return { top: clampY(midY), left: rect.left - tip.w - gap }
    // No side has room (a very tall card): sit at the bottom of the screen, over the lower part of it.
    default: return { top: vh - tip.h - MARGIN, left: clampX(vw - tip.w - MARGIN * 2) }
  }
}

/**
 * A guided tour that points at the real controls. It runs on a private, locked copy of the app with sample data
 * (see TourDemo), so it can never spend an analysis, save, or send anything, and it never touches the user's
 * own screen. A dimmed spotlight glides from one control to the next, with a tip beside it.
 */
export function FeatureTour({ session, onClose }: { session: Session | null; onClose: () => void }) {
  const [at, setAt] = useState(0)
  const [acting, setActing] = useState(false)
  const [briefing, setBriefing] = useState(false)
  const [settledAt, setSettledAt] = useState(-1)
  const [size, setSize] = useState({ vw: window.innerWidth, vh: window.innerHeight })
  const [tip, setTip] = useState({ w: 352, h: 220 })
  const tipRef = useRef<HTMLDivElement>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  const timers = useRef<number[]>([])

  const step = STEPS[at]
  const last = at === STEPS.length - 1
  const rect = useTargetRect(step.target, at)

  // Glide between controls; once there, follow it instantly (so scrolling does not lag behind).
  const gliding = settledAt !== at
  useEffect(() => {
    const t = window.setTimeout(() => setSettledAt(at), 750)
    return () => window.clearTimeout(t)
  }, [at])

  useEffect(() => {
    const pending = timers.current
    const onResize = () => setSize({ vw: window.innerWidth, vh: window.innerHeight })
    window.addEventListener('resize', onResize)
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      pending.forEach((t) => window.clearTimeout(t))
      window.removeEventListener('resize', onResize)
      document.body.style.overflow = previous
    }
  }, [])

  useEffect(() => {
    const el = tipRef.current
    if (!el) return
    const measure = () => setTip((old) => (Math.abs(old.w - el.offsetWidth) > 1 || Math.abs(old.h - el.offsetHeight) > 1 ? { w: el.offsetWidth, h: el.offsetHeight } : old))
    const observer = new ResizeObserver(measure)
    observer.observe(el)
    return () => observer.disconnect()
  }, [])

  // The tip's heading takes focus on each step, so a screen reader starts on the new step.
  useEffect(() => {
    heading.current?.focus()
  }, [at])

  // Back onto a step whose control only exists after an earlier click (the answers to apply): bring it back.
  useEffect(() => {
    if (!step.ensure || !step.target) return
    const t = window.setTimeout(() => {
      if (!visible(find(step.target!))) find(step.ensure!)?.click()
    }, 350)
    timers.current.push(t)
    return () => window.clearTimeout(t)
  }, [step])

  const go = (n: number) => setAt(Math.min(STEPS.length - 1, Math.max(0, n)))

  /** Click the real control (in the locked demo), let it run, then move on. */
  const act = () => {
    if (!step.act || acting) return
    setActing(true)
    find(step.target!)?.click()
    timers.current.push(
      window.setTimeout(() => {
        setBriefing(false)
        setActing(false)
        setAt((n) => n + 1)
      }, step.act.settle),
    )
  }
  const next = () => (last ? onClose() : step.act ? act() : go(at + 1))

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.stopPropagation()
      onClose()
    } else if (e.key === 'ArrowRight' && !acting) next()
    else if (e.key === 'ArrowLeft' && !acting) go(at - 1)
    else if (e.key === 'Tab' && tipRef.current) {
      const buttons = [...tipRef.current.querySelectorAll<HTMLElement>('button:not([disabled])')]
      if (buttons.length === 0) return
      const [first, lastBtn] = [buttons[0], buttons[buttons.length - 1]]
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault()
        lastBtn.focus()
      } else if (!e.shiftKey && document.activeElement === lastBtn) {
        e.preventDefault()
        first.focus()
      }
    }
  }

  const centered = !step.target || !rect
  const pos = placeTip(centered ? null : rect, tip, size.vw, size.vh, step.place)
  const glide = gliding ? 'tour-glide' : ''

  return (
    <>
      <TourDemo session={session} page={step.page} stage={step.stage} briefing={briefing} onBrief={() => setBriefing(true)} />

      <div className="fixed inset-0 z-[70]" onKeyDown={onKeyDown}>
        {/* Dim everything, and cut a lit hole around the control being pointed at. */}
        {centered ? (
          <div className="absolute inset-0 bg-neutral-950/70 backdrop-blur-sm" />
        ) : (
          <div
            aria-hidden="true"
            className={`tour-spot absolute rounded-2xl ${glide}`}
            style={{ top: rect!.top, left: rect!.left, width: rect!.width, height: rect!.height }}
          />
        )}

        {/* A control to do something on: click the lit hole itself. */}
        {step.act && !centered && (
          <button
            type="button"
            aria-label={`Click to do this step: ${step.title}`}
            tabIndex={-1}
            disabled={acting}
            onClick={act}
            className={`absolute cursor-pointer rounded-2xl ${glide}`}
            style={{ top: rect!.top, left: rect!.left, width: rect!.width, height: rect!.height }}
          />
        )}

        <div
          ref={tipRef}
          role="dialog"
          aria-modal="true"
          aria-labelledby="tour-title"
          className={`absolute overflow-hidden bg-white shadow-[0_24px_60px_-12px_rgb(0_0_0/0.55)] ring-1 ring-black/5 ${glide} ${centered && step.id === 'welcome' ? 'w-[30rem] rounded-3xl' : 'w-[22rem] rounded-2xl'}`}
          style={{ top: pos.top, left: pos.left, maxWidth: 'calc(100vw - 28px)' }}
        >
          {step.id === 'welcome' && (
            <div className="relative overflow-hidden bg-neutral-950 px-6 py-5 text-white">
              <div aria-hidden="true" className="pointer-events-none absolute inset-0">
                <div className="aurora absolute -top-20 -left-12 size-56 rounded-full bg-accent/50 blur-3xl" />
                <div className="aurora absolute -right-16 -bottom-20 size-56 rounded-full bg-aqua/30 blur-3xl [animation-delay:-7s]" />
              </div>
              <span className="relative flex size-12 items-center justify-center rounded-2xl bg-gradient-to-br from-accent to-aqua shadow-[0_10px_24px_-10px_rgb(109_94_252/0.9)]">
                <Icon name="sparkle" className="size-6" />
              </span>
            </div>
          )}
          <div className="p-5">
            <p className="text-[11px] font-semibold tracking-[0.14em] text-accent-deep uppercase">
              Step {at + 1} of {STEPS.length}
            </p>
            <h2 id="tour-title" ref={heading} tabIndex={-1} className="mt-1.5 text-lg font-semibold tracking-tight outline-none">
              {step.title}
            </h2>
            <p className="mt-1.5 text-sm leading-6 text-neutral-600">{step.text}</p>
            {step.act && (
              <p className="mt-2.5 flex items-center gap-2 text-xs font-medium text-accent-deep">
                <span aria-hidden="true" className="dot-live size-2 rounded-full bg-accent" />
                {acting ? 'Working…' : 'Click the lit-up button yourself, or press Next.'}
              </p>
            )}

            <div className="mt-4 h-1 overflow-hidden rounded-full bg-neutral-200" aria-hidden="true">
              <div className="bar-fill h-full rounded-full transition-all duration-500" style={{ width: `${((at + 1) / STEPS.length) * 100}%` }} />
            </div>

            <div className="mt-4 flex items-center justify-between gap-2">
              {last ? <span /> : (
                <Button variant="link" size="sm" onClick={onClose}>
                  Skip tour
                </Button>
              )}
              <div className="flex items-center gap-2">
                {at > 0 && (
                  <Button size="sm" onClick={() => go(at - 1)} disabled={acting}>
                    Back
                  </Button>
                )}
                <Button variant="primary" size="sm" onClick={next} disabled={acting}>
                  {last ? 'Start briefing' : at === 0 ? 'Start the tour' : 'Next'}
                </Button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </>
  )
}
