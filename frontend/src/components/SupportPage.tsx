import { hasSupport, telHref, type Support } from '../lib/supportDetails'
import { useCopy } from '../lib/useCopy'
import { Button } from '../widgets'
import { Icon, type IconName } from './Icon'

function Row({ icon, label, children, actions }: { icon: IconName; label: string; children: React.ReactNode; actions?: React.ReactNode }) {
  return (
    <li className="card card-lift flex flex-wrap items-center gap-4 p-5">
      <span className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-accent to-aqua text-white shadow-[0_10px_20px_-10px_rgb(109_94_252/0.9)]">
        <Icon name={icon} className="size-6" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="eyebrow">{label}</p>
        <p className="mt-1.5 text-lg font-semibold tracking-tight break-words">{children}</p>
      </div>
      {actions && <div className="flex shrink-0 flex-wrap gap-2">{actions}</div>}
    </li>
  )
}

/** How to reach the people behind BriefReady. The details come from the .env file; anything not set is left out. */
export function SupportPage({ support }: { support: Support }) {
  const { copy, label } = useCopy()

  return (
    <div className="page-in">
      <h2 className="page-title mb-8">Support</h2>

      {!hasSupport(support) ? (
        <div className="card flex flex-col items-center px-6 py-14 text-center">
          <span className="bob flex size-16 items-center justify-center rounded-2xl bg-gradient-to-br from-accent-soft to-white shadow-lift ring-1 ring-accent/20">
            <Icon name="support" className="size-7 text-accent" />
          </span>
          <p className="mt-4 font-medium">Support details have not been set up yet</p>
          <p className="mt-1 max-w-md text-sm text-neutral-500">
            Add SUPPORT_EMAIL (and, if you like, SUPPORT_PHONE, SUPPORT_HOURS and SUPPORT_URL) to the .env file, then restart the app.
          </p>
        </div>
      ) : (
        <ul data-tour="support-card" className="stagger grid gap-4 lg:grid-cols-2">
          {support.email && (
            <Row
              icon="mail"
              label="Email"
              actions={
                <>
                  <Button variant="primary" size="sm" href={`mailto:${support.email}?subject=${encodeURIComponent('BriefReady support')}`}>
                    Write to us
                  </Button>
                  <Button size="sm" onClick={() => copy(support.email!)}>
                    {label('Copy address')}
                  </Button>
                </>
              }
            >
              {support.email}
            </Row>
          )}
          {support.phone && (
            <Row
              icon="phone"
              label="Phone"
              actions={
                <Button variant="primary" size="sm" href={telHref(support.phone)}>
                  Call
                </Button>
              }
            >
              {support.phone}
            </Row>
          )}
          {support.hours && (
            <Row icon="clock" label="Hours">
              {support.hours}
            </Row>
          )}
          {support.url && (
            <Row
              icon="globe"
              label="Help and website"
              actions={
                <Button variant="primary" size="sm" href={support.url} target="_blank" rel="noopener noreferrer">
                  Open
                </Button>
              }
            >
              {support.url.replace(/^https?:\/\//, '').replace(/\/$/, '')}
            </Row>
          )}
        </ul>
      )}
    </div>
  )
}
