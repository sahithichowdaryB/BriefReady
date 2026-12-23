import { Icon, type IconName } from './Icon'

const STEPS: { icon: IconName; title: string; line: string }[] = [
  { icon: 'paste', title: 'Paste', line: "Drop in the client's message" },
  { icon: 'sparkle', title: 'Brief', line: 'Every requirement, traced' },
  { icon: 'send', title: 'Ask', line: 'Send the questions' },
  { icon: 'reply', title: 'Reconcile', line: 'Paste their reply' },
]

/** The whole flow at a glance, for the Analyse page before anything has been pasted. */
export function HowItWorks() {
  return (
    <ol aria-label="How it works" className="stagger mb-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      {STEPS.map((step, i) => (
        <li
          key={step.title}
          className="group card card-lift relative flex items-center gap-4 overflow-hidden px-4 py-4"
        >
          <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-accent to-aqua text-white shadow-[0_8px_18px_-8px_rgb(109_94_252/0.9)] transition-transform duration-300 group-hover:scale-110 group-hover:-rotate-3">
            <Icon name={step.icon} className="size-5" />
          </span>
          <span className="min-w-0">
            <span className="block text-sm font-semibold">{step.title}</span>
            <span className="block text-xs leading-5 text-neutral-500">{step.line}</span>
          </span>
          <span
            aria-hidden="true"
            className="absolute top-2 right-3 text-4xl font-semibold tracking-tighter text-neutral-900/[0.05] tabular-nums"
          >
            {i + 1}
          </span>
        </li>
      ))}
    </ol>
  )
}
