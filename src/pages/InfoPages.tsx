import {Mail, MapPin, Phone, ShieldCheck} from 'lucide-react';
import {useAuth} from '../context/AuthContext';
import {formatMoney, ZMC_CONTACT, ZMC_IMAGES} from '../lib/constants';
import {WhatsAppHelpDeskWidget} from '../components/WhatsAppChatWidget';
import type {AppRoute} from '../components/Navbar';

export function HowItWorksPage({onNavigate}: {onNavigate: (r: AppRoute) => void}) {
  const {settings, cms} = useAuth();

  return (
    <main className="mx-auto max-w-5xl px-4 py-12 sm:px-6 lg:px-8">
      <h1 className="font-display text-3xl font-bold text-zmc-ink sm:text-4xl">
        How Zimbabwe Maids Centre Works
      </h1>
      <p className="mt-2 max-w-2xl text-sm text-zmc-ink-muted sm:text-base">
        {cms.howItWorksSubtitle ||
          'A transparent digital hiring workflow protecting both employers and domestic workers.'}
      </p>

      <div className="mt-10 grid grid-cols-1 gap-8 md:grid-cols-2">
        <section className="rounded-xl border border-zmc-line bg-zmc-surface p-6">
          <h2 className="font-display text-xl font-bold text-zmc-ink">
            For Employers &amp; Households
          </h2>
          <ol className="mt-4 space-y-4 text-sm text-zmc-ink-secondary">
            <li>
              <strong className="text-zmc-ink">01. Browse free:</strong> Search candidates by city,
              suburb, category, experience, accommodation, and verification status.
            </li>
            <li>
              <strong className="text-zmc-ink">02. Pay {formatMoney(settings.employerSubPrice, settings.currency)} to view contacts:</strong> Activate profile viewing access to see verified phone and WhatsApp details. This{' '}
              <strong className="text-zmc-ink">
                {formatMoney(settings.employerSubPrice, settings.currency)} is deducted from your{' '}
                {settings.placementFeePercent}% placement fee
              </strong>
              .
            </li>
            <li>
              <strong className="text-zmc-ink">03. Hire &amp; pay balance:</strong> After hiring,
              settle only the remaining balance of your{' '}
              <span className="font-mono font-semibold text-zmc-ink">
                {settings.placementFeePercent}%
              </span>{' '}
              placement fee (less {formatMoney(settings.employerSubPrice, settings.currency)} paid),
              plus deduct the employee’s{' '}
              <span className="font-mono font-semibold text-zmc-ink">
                {settings.employeePlacementFeePercent ?? 26}%
              </span>{' '}
              first-salary fee and pay it directly to ZMC.
            </li>
            <li>
              <strong className="text-zmc-ink">04. Guarantee &amp; follow-ups:</strong> Every formal
              placement includes structured follow-ups and a{' '}
              <span className="font-mono font-semibold text-zmc-ink">
                {settings.guaranteePeriodDays}-day
              </span>{' '}
              replacement guarantee window.
            </li>
          </ol>
          <button
            type="button"
            onClick={() => onNavigate('workers')}
            className="mt-6 rounded-lg bg-zmc-orange px-4 py-2.5 text-sm font-semibold text-white hover:bg-zmc-orange-hover cursor-pointer"
          >
            Find Domestic Workers
          </button>
        </section>

        <section className="rounded-xl border border-zmc-line bg-zmc-surface p-6">
          <h2 className="font-display text-xl font-bold text-zmc-ink">
            For Domestic Workers &amp; Job Seekers
          </h2>
          <ol className="mt-4 space-y-4 text-sm text-zmc-ink-secondary">
            <li>
              <strong className="text-zmc-ink">01. Register &amp; pay admin fee:</strong> Create
              your unique ZMC employee ID and pay the{' '}
              <span className="font-mono font-semibold text-zmc-ink">
                {formatMoney(settings.employeeSubPrice, settings.currency)} non-refundable admin fee
              </span>
              .
            </li>
            <li>
              <strong className="text-zmc-ink">02. Get verified:</strong> Submit ID, police
              clearance, and reference details securely to earn verification badges.
            </li>
            <li>
              <strong className="text-zmc-ink">03. Apply to vacancies:</strong> Browse jobs free and
              apply ({formatMoney(settings.jobApplicationFee, settings.currency)} per application or{' '}
              {formatMoney(settings.applicationPackagePrice, settings.currency)} for{' '}
              {settings.applicationPackageCount} credits).
            </li>
            <li>
              <strong className="text-zmc-ink">04. {settings.employeePlacementFeePercent ?? 26}% first-salary fee:</strong> Upon
              successful placement,{' '}
              <span className="font-mono font-semibold text-zmc-ink">
                {settings.employeePlacementFeePercent ?? 26}%
              </span>{' '}
              of your first salary is deducted by the employer and paid directly into ZMC’s account.
            </li>
          </ol>
          <button
            type="button"
            onClick={() => onNavigate('jobs')}
            className="mt-6 rounded-lg bg-zmc-green px-4 py-2.5 text-sm font-semibold text-white hover:bg-zmc-green-hover cursor-pointer"
          >
            Browse Open Jobs
          </button>
        </section>
      </div>
    </main>
  );
}

export function AboutPage() {
  const {cms} = useAuth();
  return (
    <main className="mx-auto max-w-4xl px-4 py-12 sm:px-6 lg:px-8">
      <div className="flex items-center gap-2 text-sm font-semibold text-zmc-green">
        <ShieldCheck className="h-4 w-4" />
        About Zimbabwe Maids Centre
      </div>
      <h1 className="mt-2 font-display text-3xl font-bold text-zmc-ink sm:text-4xl">
        {cms.aboutHeading}
      </h1>
      <div className="mt-6 space-y-4 text-base text-zmc-ink-secondary leading-relaxed">
        <p>{cms.aboutParagraph1}</p>
        <p>{cms.aboutParagraph2}</p>
      </div>
      <div className="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-3 border-t border-zmc-line pt-8">
        <div>
          <h3 className="font-display text-lg font-semibold text-zmc-ink">Strict Screening</h3>
          <p className="mt-1 text-sm text-zmc-ink-muted">
            Separate verification badges clearly distinguish phone, ID, reference, and document
            checks from paid promotion.
          </p>
        </div>
        <div>
          <h3 className="font-display text-lg font-semibold text-zmc-ink">Protected Privacy</h3>
          <p className="mt-1 text-sm text-zmc-ink-muted">
            Employee contact details, IDs, and documents are isolated from public listings at the
            database security layer.
          </p>
        </div>
        <div>
          <h3 className="font-display text-lg font-semibold text-zmc-ink">Ongoing Support</h3>
          <p className="mt-1 text-sm text-zmc-ink-muted">
            Scheduled post-placement follow-ups and a structured replacement case workflow keep
            placements sustainable.
          </p>
        </div>
      </div>
    </main>
  );
}

export function ContactPage() {
  const {cms} = useAuth();
  return (
    <main className="mx-auto max-w-4xl px-4 py-12 sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-center gap-5">
        <div className="flex h-20 w-20 shrink-0 items-center justify-center rounded-full border border-zmc-line bg-white p-1">
          <img
            src={ZMC_IMAGES.logo}
            alt="Zimbabwe Maids Centre logo"
            className="h-full w-full rounded-full object-contain"
          />
        </div>
        <div>
          <h1 className="font-display text-3xl font-bold text-zmc-ink sm:text-4xl">
            Contact Zimbabwe Maids Centre
          </h1>
          <p className="mt-1 text-sm text-zmc-ink-muted">
            Reach our recruitment, verification, or finance desk across Zimbabwe.
          </p>
        </div>
      </div>

      <div className="mt-8 grid grid-cols-1 gap-6 md:grid-cols-2">
        <div className="space-y-4 rounded-xl border border-zmc-line bg-zmc-surface p-6">
          <div className="flex items-start gap-3">
            <MapPin className="mt-0.5 h-5 w-5 text-zmc-orange" />
            <div>
              <h2 className="text-sm font-semibold text-zmc-ink">Office &amp; Coverage</h2>
              <p className="text-sm text-zmc-ink-secondary">{cms.contactAddress}</p>
            </div>
          </div>
          <div className="flex items-start gap-3">
            <Phone className="mt-0.5 h-5 w-5 text-zmc-orange" />
            <div>
              <h2 className="text-sm font-semibold text-zmc-ink">Phone &amp; WhatsApp Numbers</h2>
              <div className="mt-1 flex flex-col gap-1 font-mono text-sm text-zmc-ink-secondary tabular-nums">
                <a href={`tel:${ZMC_CONTACT.phoneTel}`} className="hover:text-zmc-orange">
                  {ZMC_CONTACT.phone} ({ZMC_CONTACT.phoneLocal})
                </a>
                <a
                  href={`https://wa.me/${ZMC_CONTACT.whatsappSecondary}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="hover:text-zmc-orange"
                >
                  {ZMC_CONTACT.whatsappSecondaryDisplay} ({ZMC_CONTACT.whatsappSecondaryLocal} · WhatsApp)
                </a>
              </div>
            </div>
          </div>
          <div className="flex items-start gap-3">
            <Mail className="mt-0.5 h-5 w-5 text-zmc-orange" />
            <div>
              <h2 className="text-sm font-semibold text-zmc-ink">Email</h2>
              <p className="text-sm text-zmc-ink-secondary">{cms.contactEmail}</p>
            </div>
          </div>
          <div className="pt-2 border-t border-zmc-line text-xs text-zmc-ink-muted">
            {cms.contactHours}
          </div>
        </div>

        <WhatsAppHelpDeskWidget
          note={
            cms.contactWhatsAppNote ||
            'Need fast assistance with employer access, EcoCash verification, employee document submission, or a placement replacement? Message our team directly on WhatsApp.'
          }
        />
      </div>
    </main>
  );
}
