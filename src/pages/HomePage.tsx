import {useEffect, useMemo, useState, type FormEvent} from 'react';
import {
  ArrowRight,
  BadgeCheck,
  Briefcase,
  CheckCircle2,
  ChevronDown,
  ExternalLink,
  Megaphone,
  MessageCircle,
  Search,
  ShieldCheck,
  Star,
  Users,
  Wrench,
  X,
} from 'lucide-react';
import {collection, getDocs, limit, query, where} from 'firebase/firestore';
import {db} from '../lib/firebase';
import {useAuth} from '../context/AuthContext';
import {
  buildWhatsAppUrl,
  formatMoney,
  safeExternalUrl,
  ZIMBABWE_CITIES,
  ZMC_CONTACT,
  ZMC_IMAGES,
} from '../lib/constants';
import {ResilientImage} from '../components/ResilientImage';
import {PaymentModal} from '../components/PaymentModal';
import {WhatsAppProfileWidget} from '../components/WhatsAppChatWidget';
import type {
  AdBanner,
  Announcement,
  EmployeePublic,
  Job,
  PaymentCategory,
  ReviewRecord,
  ServiceProvider,
} from '../types/zmc';
import type {AppRoute} from '../components/Navbar';

export type QuickSearchTarget = 'workers' | 'jobs' | 'services';
type ShowcaseTab = 'workers' | 'jobs' | 'services';

interface HomePageProps {
  onNavigate: (route: AppRoute) => void;
  onQuickSearch: (target: QuickSearchTarget, category: string, city: string) => void;
  onSelectCategory: (category: string) => void;
  onOpenAuth: (role?: 'employer' | 'employee' | 'service_provider') => void;
}

export function HomePage({
  onNavigate,
  onQuickSearch,
  onSelectCategory,
  onOpenAuth,
}: HomePageProps) {
  const {firebaseUser, settings, cms, categories} = useAuth();
  const [featuredWorkers, setFeaturedWorkers] = useState<EmployeePublic[]>([]);
  const [recentJobs, setRecentJobs] = useState<Job[]>([]);
  const [serviceProviders, setServiceProviders] = useState<ServiceProvider[]>([]);
  const [reviews, setReviews] = useState<ReviewRecord[]>([]);
  const [notices, setNotices] = useState<Announcement[]>([]);
  const [ads, setAds] = useState<AdBanner[]>([]);
  const [dismissedIds, setDismissedIds] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);

  const [searchTarget, setSearchTarget] = useState<QuickSearchTarget>('workers');
  const [searchCategory, setSearchCategory] = useState('');
  const [searchCity, setSearchCity] = useState('');
  const [activeShowcase, setActiveShowcase] = useState<ShowcaseTab>('workers');
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  const [payState, setPayState] = useState<{
    open: boolean;
    category: PaymentCategory;
    amount: number;
    description: string;
  }>({
    open: false,
    category: 'Employer subscription',
    amount: 0,
    description: '',
  });

  const handleOpenPay = (
    role: 'employer' | 'employee',
    category: PaymentCategory,
    amount: number,
    description: string,
  ) => {
    if (!firebaseUser) {
      onOpenAuth(role);
      return;
    }
    setPayState({open: true, category, amount, description});
  };

  useEffect(() => {
    let active = true;
    async function loadHomeData() {
      try {
        const [empSnap, jobSnap, svcSnap, revSnap, annSnap, adSnap] = await Promise.all([
          getDocs(
            query(
              collection(db, 'employees'),
              where('availabilityStatus', '!=', ''),
              limit(8),
            ),
          ),
          getDocs(query(collection(db, 'jobs'), where('status', '!=', 'Cancelled'), limit(6))),
          getDocs(
            query(collection(db, 'serviceProviders'), where('providerCode', '!=', ''), limit(4)),
          ).catch(() => null),
          getDocs(query(collection(db, 'reviews'), where('status', '==', 'published'), limit(3))),
          getDocs(
            query(collection(db, 'announcements'), where('active', '==', true), limit(3)),
          ).catch(() => null),
          getDocs(query(collection(db, 'ads'), where('active', '==', true), limit(5))).catch(
            () => null,
          ),
        ]);
        if (!active) return;
        const allEmps = empSnap.docs.map((d) => ({id: d.id, ...d.data()}) as EmployeePublic);
        allEmps.sort((a, b) => Number(b.isFeatured) - Number(a.isFeatured));
        setFeaturedWorkers(allEmps.slice(0, 4));
        setRecentJobs(jobSnap.docs.map((d) => ({id: d.id, ...d.data()}) as Job).slice(0, 4));
        if (svcSnap) {
          const allSvc = svcSnap.docs.map((d) => ({id: d.id, ...d.data()}) as ServiceProvider);
          allSvc.sort((a, b) => Number(Boolean(b.verified)) - Number(Boolean(a.verified)));
          setServiceProviders(allSvc.slice(0, 4));
        }
        setReviews(revSnap.docs.map((d) => ({id: d.id, ...d.data()}) as ReviewRecord));
        if (annSnap) {
          setNotices(annSnap.docs.map((d) => ({id: d.id, ...d.data()}) as Announcement));
        }
        if (adSnap) {
          setAds(
            adSnap.docs
              .map((d) => ({id: d.id, ...d.data()}) as AdBanner)
              .filter((a) => a.slot === 'homepage_banner'),
          );
        }
      } catch {
        // Public listings may be empty initially
      } finally {
        if (active) setLoading(false);
      }
    }
    void loadHomeData();
    return () => {
      active = false;
    };
  }, []);

  const searchCategoryOptions = useMemo(
    () =>
      searchTarget === 'services'
        ? categories.homeServiceCategories
        : categories.domesticCategories,
    [searchTarget, categories.domesticCategories, categories.homeServiceCategories],
  );

  const handleQuickSearchSubmit = (e: FormEvent) => {
    e.preventDefault();
    onQuickSearch(searchTarget, searchCategory, searchCity);
  };

  const visibleNotices = notices.filter((n) => !dismissedIds.includes(n.id));

  const empPct = settings.placementFeePercent ?? 30;
  const workerPct = settings.employeePlacementFeePercent ?? 26;
  const dayPassPrice = settings.homeServiceDayPassPrice ?? 5;
  const monthPassPrice = settings.homeServiceMonthPassPrice ?? 20;
  const minJobFee = settings.homeServiceMinJobFee ?? 10;
  const svcCommPct = settings.homeServiceCommissionPercent ?? 15;
  const sampleSalary = 200;
  const sampleEmpGross = Math.round(sampleSalary * (empPct / 100) * 100) / 100;
  const sampleEmpBalance = Math.max(0, sampleEmpGross - settings.employerSubPrice);
  const sampleWorkerFee = Math.round(sampleSalary * (workerPct / 100) * 100) / 100;
  const sampleWorkerNet = Math.max(0, sampleSalary - sampleWorkerFee);

  const faqs = [
    {
      q: `How does the ${formatMoney(settings.employerSubPrice, settings.currency)} employer viewing fee work?`,
      a: `Pay ${formatMoney(settings.employerSubPrice, settings.currency)} to unlock protected candidate contact details for ${settings.subscriptionDays} days. When you confirm a hire, that ${formatMoney(settings.employerSubPrice, settings.currency)} is deducted in full from your ${empPct}% placement fee—you pay only the remaining balance after hire.`,
    },
    {
      q: `How is the ${workerPct}% employee placement fee paid?`,
      a: `Employees pay a ${workerPct}% placement fee from their first month’s salary. The employer deducts ${workerPct}% from the first salary and pays it directly into Zimbabwe Maids Centre’s account. On a ${formatMoney(sampleSalary, settings.currency)} salary, ${formatMoney(sampleWorkerFee, settings.currency)} goes to ZMC and ${formatMoney(sampleWorkerNet, settings.currency)} goes net to the employee.`,
    },
    {
      q: `Is the ${formatMoney(settings.employeeSubPrice, settings.currency)} employee admin fee refundable?`,
      a: `No. The ${formatMoney(settings.employeeSubPrice, settings.currency)} employee admin fee is strictly non-refundable and covers onboarding and vetting administration.`,
    },
    {
      q: 'How do Home Services verification and fees work?',
      a: `Service providers submit IDs, Police Clearances, portfolios, and—for companies—Company Profiles and Certificates of Incorporation before verification. Clients pay ${formatMoney(dayPassPrice, settings.currency)} for a 1-day pass or ${formatMoney(monthPassPrice, settings.currency)} for a 1-month pass to contact verified suppliers directly. Suppliers pay a minimum of ${formatMoney(minJobFee, settings.currency)} per job and ${svcCommPct}% of the invoice.`,
    },
  ];

  return (
    <main className="pb-16 md:pb-0">
      {/* Active Admin Broadcast Notices */}
      {visibleNotices.length > 0 && (
        <div className="divide-y divide-white/15">
          {visibleNotices.map((n) => (
            <div
              key={n.id}
              className={
                n.tone === 'warning'
                  ? 'bg-zmc-orange text-white'
                  : n.tone === 'success'
                    ? 'bg-zmc-green text-white'
                    : 'bg-zmc-ink text-white'
              }
            >
              <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-2 text-xs sm:px-6 lg:px-8">
                <div className="flex items-start gap-2">
                  <Megaphone className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>
                    <strong className="font-semibold">{n.title}:</strong> {n.message}
                  </span>
                </div>
                <button
                  type="button"
                  aria-label="Dismiss notice"
                  onClick={() => setDismissedIds((prev) => [...prev, n.id])}
                  className="rounded p-1 hover:bg-white/15 shrink-0 cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* 1. Compact Hero + Quick Search */}
      <section className="border-b border-zmc-line bg-zmc-surface">
        <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8 lg:py-14">
          <div className="grid grid-cols-1 items-center gap-8 lg:grid-cols-12 lg:gap-12">
            <div className="lg:col-span-6">
              <div className="inline-flex items-center gap-2 text-xs font-semibold text-zmc-orange">
                <ShieldCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{cms.heroEyebrow}</span>
              </div>
              <h1
                className="mt-3 font-display font-bold tracking-tight text-zmc-ink leading-[1.08]"
                style={{fontSize: 'clamp(2.15rem, 4vw, 3.35rem)'}}
              >
                {cms.heroHeadline}
              </h1>
              <p className="mt-4 max-w-xl text-sm sm:text-base text-zmc-ink-secondary leading-relaxed">
                {cms.heroSubheadline}
              </p>

              <div className="mt-6 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => onNavigate('workers')}
                  className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-zmc-orange px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-zmc-orange-hover cursor-pointer"
                >
                  Find Workers
                  <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('jobs')}
                  className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-zmc-green px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-zmc-green-hover cursor-pointer"
                >
                  Find Jobs
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('services')}
                  className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-zmc-line bg-zmc-surface px-5 py-2.5 text-sm font-semibold text-zmc-ink transition-colors hover:border-zmc-orange hover:text-zmc-orange cursor-pointer"
                >
                  Home Services
                </button>
              </div>
            </div>

            <div className="lg:col-span-6">
              <div className="overflow-hidden rounded-2xl border border-zmc-line bg-zmc-canvas shadow-sm aspect-[16/10]">
                <ResilientImage
                  src={ZMC_IMAGES.hero}
                  alt="Professional team of African cleaners, maids, nurse aides, nannies, and chefs in uniform"
                  loading="eager"
                  className="h-full w-full object-cover object-top"
                  fallbackTitle="Zimbabwe Maids Centre"
                />
              </div>
            </div>
          </div>

          {/* Quick Search Bar */}
          <form
            onSubmit={handleQuickSearchSubmit}
            className="mt-8 rounded-2xl border border-zmc-line bg-zmc-canvas p-4 shadow-sm sm:p-5"
          >
            <div className="grid grid-cols-1 gap-3 md:grid-cols-12 md:items-end">
              <div className="md:col-span-4">
                <label
                  htmlFor="home-search-target"
                  className="block text-xs font-semibold text-zmc-ink-muted mb-1.5"
                >
                  What are you looking for?
                </label>
                <div className="grid grid-cols-3 gap-1 rounded-lg border border-zmc-line bg-zmc-surface p-1">
                  {(
                    [
                      {id: 'workers', label: 'Workers'},
                      {id: 'jobs', label: 'Jobs'},
                      {id: 'services', label: 'Services'},
                    ] as const
                  ).map((item) => (
                    <button
                      key={item.id}
                      id={item.id === 'workers' ? 'home-search-target' : undefined}
                      type="button"
                      onClick={() => {
                        setSearchTarget(item.id);
                        setSearchCategory('');
                      }}
                      className={`rounded-md py-1.5 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                        searchTarget === item.id
                          ? 'bg-zmc-ink text-white'
                          : 'text-zmc-ink-secondary hover:text-zmc-ink'
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="md:col-span-3">
                <label
                  htmlFor="home-search-cat"
                  className="block text-xs font-semibold text-zmc-ink-muted mb-1.5"
                >
                  Category
                </label>
                <select
                  id="home-search-cat"
                  value={searchCategory}
                  onChange={(e) => setSearchCategory(e.target.value)}
                  className="w-full rounded-lg border border-zmc-line bg-zmc-surface px-3 py-2 text-sm text-zmc-ink"
                >
                  <option value="">All categories</option>
                  {searchCategoryOptions.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>

              <div className="md:col-span-3">
                <label
                  htmlFor="home-search-city"
                  className="block text-xs font-semibold text-zmc-ink-muted mb-1.5"
                >
                  City / Town
                </label>
                <select
                  id="home-search-city"
                  value={searchCity}
                  onChange={(e) => setSearchCity(e.target.value)}
                  className="w-full rounded-lg border border-zmc-line bg-zmc-surface px-3 py-2 text-sm text-zmc-ink"
                >
                  <option value="">All cities</option>
                  {ZIMBABWE_CITIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>

              <div className="md:col-span-2">
                <button
                  type="submit"
                  className="flex min-h-10 w-full items-center justify-center gap-2 rounded-lg bg-zmc-orange px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-zmc-orange-hover cursor-pointer"
                >
                  <Search className="h-4 w-4 shrink-0" aria-hidden="true" />
                  Search
                </button>
              </div>
            </div>
          </form>
        </div>
      </section>

      {/* 2. Pricing & Payment Showcase (On Top) */}
      <section
        id="pricing-showcase"
        className="scroll-mt-20 border-b border-zmc-line bg-zmc-canvas"
      >
        <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="text-xs font-semibold text-zmc-orange">Transparent Fees &amp; Pricing</p>
              <h2 className="mt-1 font-display text-2xl sm:text-3xl font-bold tracking-tight text-zmc-ink">
                Simple pricing for clients, helpers &amp; suppliers
              </h2>
              <p className="mt-1.5 text-sm text-zmc-ink-secondary">
                See exact fees upfront and pay directly to unlock contacts, apply for jobs, or get verified.
              </p>
            </div>
            <div className="text-xs font-medium text-zmc-ink-muted">
              {settings.guaranteePeriodDays}-day replacement guarantee on confirmed hires
            </div>
          </div>

          <div className="mt-7 grid grid-cols-1 gap-6 lg:grid-cols-2">
            {/* Employers / Clients */}
            <div className="flex flex-col rounded-2xl border border-zmc-line bg-zmc-surface p-6 shadow-sm">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="text-xs font-semibold text-zmc-orange">For Clients &amp; Employers</div>
                  <h3 className="mt-1 font-display text-xl font-bold text-zmc-ink">
                    Hire Verified Domestic Workers
                  </h3>
                </div>
                <Users className="h-5 w-5 text-zmc-orange shrink-0 mt-1" aria-hidden="true" />
              </div>

              <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2 flex-1">
                <div className="flex flex-col rounded-xl border border-zmc-line bg-zmc-canvas p-4">
                  <div className="text-xs font-medium text-zmc-ink-muted">Profile Viewing Fee</div>
                  <div className="mt-1 font-mono text-2xl font-bold text-zmc-orange tabular-nums">
                    {formatMoney(settings.employerSubPrice, settings.currency)}
                  </div>
                  <p className="mt-2 text-xs text-zmc-ink-secondary leading-relaxed flex-1">
                    Unlocks phone &amp; WhatsApp contacts for {settings.subscriptionDays} days.{' '}
                    <strong className="text-zmc-ink">Deducted in full</strong> from your {empPct}%
                    placement fee after hire.
                  </p>
                  <button
                    type="button"
                    onClick={() =>
                      handleOpenPay(
                        'employer',
                        'Employer subscription',
                        settings.employerSubPrice,
                        `Employer Profile Viewing Fee (deducted from ${empPct}% placement fee)`,
                      )
                    }
                    className="mt-4 w-full rounded-lg bg-zmc-orange px-3 py-2 text-xs font-semibold text-white hover:bg-zmc-orange-hover cursor-pointer"
                  >
                    {firebaseUser
                      ? `Pay ${formatMoney(settings.employerSubPrice, settings.currency)} to View Profiles`
                      : `Sign In & Pay ${formatMoney(settings.employerSubPrice, settings.currency)}`}
                  </button>
                </div>

                <div className="flex flex-col rounded-xl border border-zmc-line bg-zmc-canvas p-4">
                  <div className="text-xs font-medium text-zmc-ink-muted">Placement Fee</div>
                  <div className="mt-1 font-mono text-2xl font-bold text-zmc-ink tabular-nums">
                    {empPct}%
                  </div>
                  <p className="mt-2 text-xs text-zmc-ink-secondary leading-relaxed flex-1">
                    Pay only the remaining balance after hire. Example (
                    {formatMoney(sampleSalary, settings.currency)} salary):{' '}
                    {formatMoney(sampleEmpGross, settings.currency)} −{' '}
                    {formatMoney(settings.employerSubPrice, settings.currency)} ={' '}
                    <strong className="text-zmc-orange">
                      {formatMoney(sampleEmpBalance, settings.currency)}
                    </strong>
                    .
                  </p>
                  <button
                    type="button"
                    onClick={() => onNavigate('post-job')}
                    className="mt-4 w-full rounded-lg bg-zmc-ink px-3 py-2 text-xs font-semibold text-white hover:opacity-90 cursor-pointer"
                  >
                    Post a Job Requirement
                  </button>
                </div>
              </div>

              <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="inline-flex items-center gap-1.5 text-zmc-ink-muted">
                  <CheckCircle2 className="h-3.5 w-3.5 text-zmc-green" aria-hidden="true" />
                  Includes {settings.guaranteePeriodDays}-day replacement guarantee
                </span>
                <a
                  href={buildWhatsAppUrl(
                    ZMC_CONTACT.whatsappPrimary,
                    'Hello Zimbabwe Maids Centre, I would like to settle my employer placement balance after hire.',
                  )}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 font-semibold text-zmc-green hover:underline"
                >
                  <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />
                  Balance Desk ({ZMC_CONTACT.phoneLocal})
                </a>
              </div>
            </div>

            {/* Employees / Helpers */}
            <div className="flex flex-col rounded-2xl border border-zmc-line bg-zmc-surface p-6 shadow-sm">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="text-xs font-semibold text-zmc-green">For Employees &amp; Helpers</div>
                  <h3 className="mt-1 font-display text-xl font-bold text-zmc-ink">
                    Register &amp; Get Placed Fast
                  </h3>
                </div>
                <Briefcase className="h-5 w-5 text-zmc-green shrink-0 mt-1" aria-hidden="true" />
              </div>

              <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2 flex-1">
                <div className="flex flex-col rounded-xl border border-zmc-line bg-zmc-canvas p-4">
                  <div className="text-xs font-medium text-zmc-ink-muted">Admin Fee (Non-Refundable)</div>
                  <div className="mt-1 font-mono text-2xl font-bold text-zmc-green tabular-nums">
                    {formatMoney(settings.employeeSubPrice, settings.currency)}
                  </div>
                  <p className="mt-2 text-xs text-zmc-ink-secondary leading-relaxed flex-1">
                    One-time onboarding &amp; vetting administration fee.{' '}
                    <strong className="text-zmc-ink">Strictly non-refundable.</strong>
                  </p>
                  <button
                    type="button"
                    onClick={() =>
                      handleOpenPay(
                        'employee',
                        'Employee subscription',
                        settings.employeeSubPrice,
                        'Employee Admin Fee (Non-Refundable)',
                      )
                    }
                    className="mt-4 w-full rounded-lg bg-zmc-green px-3 py-2 text-xs font-semibold text-white hover:bg-zmc-green-hover cursor-pointer"
                  >
                    {firebaseUser
                      ? `Pay ${formatMoney(settings.employeeSubPrice, settings.currency)} Admin Fee`
                      : `Sign In & Pay ${formatMoney(settings.employeeSubPrice, settings.currency)}`}
                  </button>
                </div>

                <div className="flex flex-col rounded-xl border border-zmc-line bg-zmc-canvas p-4">
                  <div className="text-xs font-medium text-zmc-ink-muted">First-Salary Placement Fee</div>
                  <div className="mt-1 font-mono text-2xl font-bold text-zmc-ink tabular-nums">
                    {workerPct}%
                  </div>
                  <p className="mt-2 text-xs text-zmc-ink-secondary leading-relaxed flex-1">
                    <strong className="text-zmc-ink">Deducted by your employer</strong> from your
                    first salary &amp; paid direct to ZMC. Example (
                    {formatMoney(sampleSalary, settings.currency)}):{' '}
                    <strong className="text-zmc-green">
                      {formatMoney(sampleWorkerFee, settings.currency)}
                    </strong>{' '}
                    to ZMC · {formatMoney(sampleWorkerNet, settings.currency)} net to you.
                  </p>
                  <button
                    type="button"
                    onClick={() => onNavigate('jobs')}
                    className="mt-4 w-full rounded-lg bg-zmc-ink px-3 py-2 text-xs font-semibold text-white hover:opacity-90 cursor-pointer"
                  >
                    Browse Open Jobs
                  </button>
                </div>
              </div>

              <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-xs">
                <button
                  type="button"
                  onClick={() =>
                    handleOpenPay(
                      'employee',
                      'Job application',
                      settings.applicationPackagePrice,
                      `${settings.applicationPackageCount}-Application Credits Pack`,
                    )
                  }
                  className="font-semibold text-zmc-green hover:underline cursor-pointer"
                >
                  Buy {settings.applicationPackageCount}-Application Pack (
                  {formatMoney(settings.applicationPackagePrice, settings.currency)})
                </button>
                <a
                  href={buildWhatsAppUrl(
                    ZMC_CONTACT.whatsappSecondary,
                    'Hello Zimbabwe Maids Centre, I need help registering as a helper / employee.',
                  )}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 font-semibold text-zmc-green hover:underline"
                >
                  <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />
                  Helper Desk ({ZMC_CONTACT.whatsappSecondaryLocal})
                </a>
              </div>
            </div>
          </div>

          {/* Home Services Pricing Banner */}
          <div className="mt-5 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-zmc-line bg-zmc-surface px-6 py-4 shadow-sm">
            <div>
              <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-zmc-green">
                <Wrench className="h-3.5 w-3.5" aria-hidden="true" />
                Verified Home Services · Traceable Suppliers
              </div>
              <p className="mt-1 text-sm text-zmc-ink-secondary">
                <strong className="text-zmc-ink">Clients:</strong>{' '}
                <span className="font-mono font-bold text-zmc-green tabular-nums">
                  {formatMoney(dayPassPrice, settings.currency)}
                </span>{' '}
                (1 day) or{' '}
                <span className="font-mono font-bold text-zmc-green tabular-nums">
                  {formatMoney(monthPassPrice, settings.currency)}
                </span>{' '}
                (1 month) to contact verified suppliers. ·{' '}
                <strong className="text-zmc-ink">Suppliers:</strong> Min{' '}
                <span className="font-mono font-bold text-zmc-orange tabular-nums">
                  {formatMoney(minJobFee, settings.currency)}
                </span>{' '}
                per job &amp;{' '}
                <span className="font-mono font-bold text-zmc-ink tabular-nums">
                  {svcCommPct}%
                </span>{' '}
                of invoice.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('services')}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-zmc-green px-4 py-2 text-xs font-semibold text-white hover:bg-zmc-green-hover cursor-pointer"
            >
              View Home Services
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>
      </section>

      {/* 3. Category Strip + Trust Figures */}
      <section className="border-b border-zmc-line bg-zmc-surface">
        <div className="mx-auto max-w-7xl px-4 py-5 sm:px-6 lg:px-8">
          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
            <span className="text-xs font-semibold text-zmc-ink-muted whitespace-nowrap shrink-0 mr-1">
              Categories:
            </span>
            {categories.domesticCategories.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => {
                  onSelectCategory(cat);
                  onNavigate('workers');
                  window.scrollTo({top: 0, behavior: 'smooth'});
                }}
                className="whitespace-nowrap shrink-0 rounded-full border border-zmc-line bg-zmc-canvas px-3.5 py-1.5 text-xs font-medium text-zmc-ink-secondary transition-colors hover:border-zmc-orange hover:text-zmc-orange cursor-pointer"
              >
                {cat}
              </button>
            ))}
          </div>

          <div className="mt-5 grid grid-cols-2 gap-4 border-t border-zmc-line pt-5 sm:grid-cols-4">
            <div>
              <div className="font-mono text-xl font-bold text-zmc-ink tabular-nums">10+ yrs</div>
              <div className="text-xs text-zmc-ink-muted">Trusted placements nationwide</div>
            </div>
            <div>
              <div className="font-mono text-xl font-bold text-zmc-orange tabular-nums">
                {empPct}%
              </div>
              <div className="text-xs text-zmc-ink-muted">
                Employer fee ({formatMoney(settings.employerSubPrice, settings.currency)} deducted)
              </div>
            </div>
            <div>
              <div className="font-mono text-xl font-bold text-zmc-green tabular-nums">
                {workerPct}%
              </div>
              <div className="text-xs text-zmc-ink-muted">
                Employee 1st-salary ({formatMoney(settings.employeeSubPrice, settings.currency)}{' '}
                admin)
              </div>
            </div>
            <div>
              <div className="font-mono text-xl font-bold text-zmc-ink tabular-nums">
                {settings.guaranteePeriodDays} days
              </div>
              <div className="text-xs text-zmc-ink-muted">Replacement guarantee</div>
            </div>
          </div>
        </div>
      </section>

      {/* 4. Tabbed Live Directory Showcase */}
      <section className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-xs font-semibold text-zmc-green">Live Directory</p>
            <h2 className="mt-1 font-display text-2xl sm:text-3xl font-bold tracking-tight text-zmc-ink">
              Explore workers, open jobs &amp; home services
            </h2>
          </div>

          <div className="flex items-center gap-1 rounded-xl border border-zmc-line bg-zmc-canvas p-1 overflow-x-auto no-scrollbar">
            {(
              [
                {id: 'workers', label: 'Screened Workers'},
                {id: 'jobs', label: 'Open Jobs'},
                {id: 'services', label: 'Home Services'},
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveShowcase(tab.id)}
                className={`whitespace-nowrap shrink-0 rounded-lg px-4 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                  activeShowcase === tab.id
                    ? 'bg-zmc-surface text-zmc-ink shadow-sm'
                    : 'text-zmc-ink-muted hover:text-zmc-ink'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {activeShowcase === 'workers' && (
          <div className="mt-6">
            {loading ? (
              <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
                {[1, 2, 3, 4].map((i) => (
                  <div
                    key={i}
                    className="h-80 animate-pulse rounded-2xl border border-zmc-line bg-zmc-canvas"
                  />
                ))}
              </div>
            ) : featuredWorkers.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-zmc-line bg-zmc-canvas p-10 text-center">
                <h3 className="font-display text-lg font-bold text-zmc-ink">
                  Candidate profiles are being verified
                </h3>
                <p className="mt-1.5 text-sm text-zmc-ink-muted max-w-md mx-auto">
                  Register as a job seeker or message our team on WhatsApp for immediate shortlists.
                </p>
                <button
                  type="button"
                  onClick={() => onOpenAuth('employee')}
                  className="mt-4 rounded-lg bg-zmc-green px-5 py-2.5 text-sm font-semibold text-white hover:bg-zmc-green-hover cursor-pointer"
                >
                  Register as Job Seeker
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
                {featuredWorkers.map((emp) => (
                  <article
                    key={emp.id}
                    onClick={() => onNavigate('workers')}
                    className="group flex flex-col overflow-hidden rounded-2xl border border-zmc-line bg-zmc-surface shadow-sm transition-all hover:border-zmc-orange cursor-pointer"
                  >
                    <div className="aspect-[4/3] w-full overflow-hidden bg-zmc-canvas">
                      <ResilientImage
                        src={emp.photoUrl || ZMC_IMAGES.housekeeper}
                        alt={emp.displayName}
                        className="h-full w-full object-cover object-top transition-transform duration-300 group-hover:scale-[1.03]"
                        fallbackTitle={emp.displayName}
                      />
                    </div>
                    <div className="flex flex-1 flex-col p-4">
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="font-display text-base font-bold text-zmc-ink truncate">
                          {emp.displayName}
                        </h3>
                        {emp.verificationStatus !== 'Unverified' && (
                          <BadgeCheck
                            className="h-4 w-4 shrink-0 text-zmc-green mt-0.5"
                            aria-label={emp.verificationStatus}
                          />
                        )}
                      </div>
                      <p className="mt-0.5 text-xs text-zmc-ink-muted">
                        {emp.category} · {emp.experienceYears} yrs exp
                      </p>
                      <p className="mt-0.5 text-xs text-zmc-ink-secondary">
                        {emp.city} – {emp.suburb}
                      </p>
                      <div className="mt-3 flex items-center justify-between border-t border-zmc-line pt-2.5 text-xs gap-2">
                        <span className="font-mono font-semibold text-zmc-ink tabular-nums">
                          {formatMoney(emp.preferredSalaryMin || 150)}
                          {emp.preferredSalaryMax ? `–${formatMoney(emp.preferredSalaryMax)}` : ''}
                        </span>
                        <span className="font-medium text-zmc-green truncate">
                          {emp.availabilityStatus}
                        </span>
                      </div>
                      <WhatsAppProfileWidget
                        employeeCode={emp.employeeCode}
                        displayName={emp.displayName}
                        category={emp.category}
                        city={emp.city}
                        variant="compact"
                      />
                    </div>
                  </article>
                ))}
              </div>
            )}

            <div className="mt-6 flex justify-end">
              <button
                type="button"
                onClick={() => onNavigate('workers')}
                className="inline-flex items-center gap-1.5 text-sm font-semibold text-zmc-orange hover:underline cursor-pointer"
              >
                View all workers <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>
        )}

        {activeShowcase === 'jobs' && (
          <div className="mt-6">
            {recentJobs.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-zmc-line bg-zmc-canvas p-10 text-center">
                <h3 className="font-display text-lg font-bold text-zmc-ink">
                  No open vacancies posted yet
                </h3>
                <button
                  type="button"
                  onClick={() => onNavigate('post-job')}
                  className="mt-4 rounded-lg bg-zmc-orange px-5 py-2.5 text-sm font-semibold text-white cursor-pointer"
                >
                  Post a Vacancy
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                {recentJobs.map((job) => (
                  <article
                    key={job.id}
                    onClick={() => onNavigate('jobs')}
                    className="flex items-center justify-between gap-4 rounded-2xl border border-zmc-line bg-zmc-surface p-5 shadow-sm transition-colors hover:border-zmc-orange cursor-pointer"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-medium text-zmc-ink-muted">
                        {job.category} · {job.employmentType} · {job.city} – {job.suburb}
                      </div>
                      <h3 className="mt-1 font-display text-lg font-bold text-zmc-ink truncate">
                        {job.title}
                      </h3>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="font-mono text-sm font-bold text-zmc-ink tabular-nums">
                        {formatMoney(job.salaryMin)}
                        {job.salaryMax ? `–${formatMoney(job.salaryMax)}` : ''}
                      </div>
                      <div className="mt-1 text-xs font-semibold text-zmc-orange">View Role →</div>
                    </div>
                  </article>
                ))}
              </div>
            )}

            <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => onNavigate('post-job')}
                className="rounded-lg bg-zmc-orange px-4 py-2 text-xs font-semibold text-white hover:bg-zmc-orange-hover cursor-pointer"
              >
                Post a Job Vacancy
              </button>
              <button
                type="button"
                onClick={() => onNavigate('jobs')}
                className="inline-flex items-center gap-1.5 text-sm font-semibold text-zmc-orange hover:underline cursor-pointer"
              >
                Browse all jobs <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>
        )}

        {activeShowcase === 'services' && (
          <div className="mt-6">
            {serviceProviders.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-zmc-line bg-zmc-canvas p-10 text-center">
                <h3 className="font-display text-lg font-bold text-zmc-ink">
                  Verified home service suppliers
                </h3>
                <p className="mt-1.5 text-sm text-zmc-ink-muted max-w-md mx-auto">
                  Submit ID, Police Clearance, portfolio, and company documents to join the verified directory.
                </p>
                <button
                  type="button"
                  onClick={() => onOpenAuth('service_provider')}
                  className="mt-4 rounded-lg bg-zmc-orange px-5 py-2.5 text-sm font-semibold text-white cursor-pointer"
                >
                  Register as Supplier
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
                {serviceProviders.map((sp) => (
                  <article
                    key={sp.id}
                    onClick={() => onNavigate('services')}
                    className="flex flex-col rounded-2xl border border-zmc-line bg-zmc-surface p-5 shadow-sm transition-colors hover:border-zmc-orange cursor-pointer"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span className="text-xs font-semibold text-zmc-green">
                        {sp.category} · {sp.supplierType || 'Specialist'}
                      </span>
                      {sp.verified && (
                        <BadgeCheck className="h-4 w-4 shrink-0 text-zmc-green" aria-label="Verified" />
                      )}
                    </div>
                    <h3 className="mt-2 font-display text-lg font-bold text-zmc-ink">
                      {sp.businessName}
                    </h3>
                    <p className="mt-1 text-xs text-zmc-ink-muted">
                      {sp.city} – {sp.suburb}
                    </p>
                    <div className="mt-auto pt-4 border-t border-zmc-line flex items-center justify-between text-xs">
                      <span className="font-mono font-semibold text-zmc-ink tabular-nums">
                        From {formatMoney(sp.basePrice)}
                      </span>
                      <span className="font-semibold text-zmc-orange">View →</span>
                    </div>
                  </article>
                ))}
              </div>
            )}

            <div className="mt-6 flex justify-end">
              <button
                type="button"
                onClick={() => onNavigate('services')}
                className="inline-flex items-center gap-1.5 text-sm font-semibold text-zmc-orange hover:underline cursor-pointer"
              >
                Explore Home Services <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>
        )}
      </section>

      {/* 5. Home Services Verification Split */}
      <section className="mx-auto max-w-7xl px-4 pb-12 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 items-stretch overflow-hidden rounded-2xl border border-zmc-line bg-zmc-canvas lg:grid-cols-12">
          <div className="lg:col-span-5 min-h-[240px]">
            <ResilientImage
              src={ZMC_IMAGES.homeServices}
              alt="Clean modern living space serviced by verified home service professionals"
              className="h-full w-full object-cover"
              fallbackTitle="ZMC Home Services"
            />
          </div>
          <div className="flex flex-col justify-center p-6 sm:p-10 lg:col-span-7">
            <p className="text-xs font-semibold text-zmc-green">Verified &amp; Traceable Suppliers</p>
            <h2 className="mt-1.5 font-display text-2xl font-bold tracking-tight text-zmc-ink">
              Safe, vetted home service specialists on demand
            </h2>
            <p className="mt-3 text-sm text-zmc-ink-secondary leading-relaxed">
              Every home service supplier must submit a National ID, Police Clearance, and Portfolio—plus
              a Company Profile and Certificate of Incorporation for companies—before receiving verified
              status. Clients unlock contacts with a{' '}
              <strong className="text-zmc-ink">
                {formatMoney(dayPassPrice, settings.currency)} 1-day pass
              </strong>{' '}
              or{' '}
              <strong className="text-zmc-ink">
                {formatMoney(monthPassPrice, settings.currency)} 1-month pass
              </strong>
              .
            </p>
            <div className="mt-5 flex flex-wrap gap-2">
              {categories.homeServiceCategories.slice(0, 6).map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => onQuickSearch('services', cat, '')}
                  className="rounded-lg border border-zmc-line bg-zmc-surface px-3 py-1.5 text-xs font-medium text-zmc-ink-secondary hover:border-zmc-orange hover:text-zmc-orange cursor-pointer"
                >
                  {cat}
                </button>
              ))}
            </div>
            <div className="mt-6">
              <button
                type="button"
                onClick={() => onNavigate('services')}
                className="inline-flex items-center gap-2 rounded-lg bg-zmc-ink px-5 py-2.5 text-sm font-semibold text-white hover:opacity-90 cursor-pointer"
              >
                Explore Home Services
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Optional Admin-Configured Sponsored Banner */}
      {ads.length > 0 && (
        <section className="mx-auto max-w-7xl px-4 pb-12 sm:px-6 lg:px-8">
          {ads.slice(0, 1).map((ad) => (
            <div
              key={ad.id}
              className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-zmc-line bg-zmc-surface p-6 shadow-sm"
            >
              <div className="max-w-2xl">
                <p className="text-xs font-medium text-zmc-ink-muted">Sponsored · {ad.sponsor}</p>
                <h3 className="mt-1 font-display text-lg font-bold text-zmc-ink">{ad.title}</h3>
                {ad.description && (
                  <p className="mt-1 text-sm text-zmc-ink-secondary">{ad.description}</p>
                )}
              </div>
              <a
                href={safeExternalUrl(ad.targetUrl)}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 rounded-lg bg-zmc-ink px-5 py-2.5 text-xs font-semibold text-white hover:opacity-90 shrink-0"
              >
                {ad.ctaLabel}
                <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
              </a>
            </div>
          ))}
        </section>
      )}

      {/* 6. FAQ & WhatsApp Help Desk / Reviews */}
      <section className="border-t border-zmc-line bg-zmc-canvas">
        <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 gap-10 lg:grid-cols-12">
            <div className={reviews.length > 0 ? 'lg:col-span-7' : 'lg:col-span-8'}>
              <p className="text-xs font-semibold text-zmc-orange">Common Questions</p>
              <h2 className="mt-1 font-display text-2xl font-bold tracking-tight text-zmc-ink">
                Fees, verification &amp; placement policies
              </h2>

              <div className="mt-5 divide-y divide-zmc-line rounded-2xl border border-zmc-line bg-zmc-surface overflow-hidden">
                {faqs.map((item, idx) => {
                  const isOpen = openFaq === idx;
                  return (
                    <div key={item.q}>
                      <button
                        type="button"
                        aria-expanded={isOpen}
                        onClick={() => setOpenFaq(isOpen ? null : idx)}
                        className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left text-sm font-semibold text-zmc-ink cursor-pointer"
                      >
                        <span>{item.q}</span>
                        <ChevronDown
                          className={`h-4 w-4 shrink-0 text-zmc-ink-muted transition-transform duration-200 ${
                            isOpen ? 'rotate-180' : ''
                          }`}
                          aria-hidden="true"
                        />
                      </button>
                      {isOpen && (
                        <p className="px-5 pb-4 text-sm text-zmc-ink-secondary leading-relaxed">
                          {item.a}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            <div className={reviews.length > 0 ? 'lg:col-span-5' : 'lg:col-span-4'}>
              <p className="text-xs font-semibold text-zmc-green">
                {reviews.length > 0 ? 'Verified Reviews' : 'Direct Help Desk'}
              </p>
              <h2 className="mt-1 font-display text-2xl font-bold tracking-tight text-zmc-ink">
                {reviews.length > 0 ? 'Client feedback' : 'Chat on WhatsApp'}
              </h2>

              {reviews.length > 0 ? (
                <div className="mt-5 space-y-4">
                  {reviews.map((rev) => (
                    <blockquote
                      key={rev.id}
                      className="rounded-2xl border border-zmc-line bg-zmc-surface p-5"
                    >
                      <div className="flex items-center gap-1 text-zmc-orange">
                        {Array.from({length: Math.round(rev.overallRating)}).map((_, i) => (
                          <Star key={i} className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                        ))}
                        <span className="ml-2 font-mono text-xs text-zmc-ink-muted tabular-nums">
                          {rev.overallRating.toFixed(1)}/5
                        </span>
                      </div>
                      <p className="mt-2 text-sm text-zmc-ink-secondary leading-relaxed">
                        “{rev.comment}”
                      </p>
                      <footer className="mt-2 text-xs text-zmc-ink-muted">
                        <strong className="font-semibold text-zmc-ink">{rev.reviewerName}</strong> ·
                        Review for {rev.targetName}
                      </footer>
                    </blockquote>
                  ))}
                </div>
              ) : (
                <div className="mt-5 rounded-2xl border border-zmc-line bg-zmc-surface p-5 space-y-3">
                  <p className="text-sm text-zmc-ink-secondary leading-relaxed">
                    Need help with EcoCash verification, hiring a maid, registering as a worker, or
                    verifying your service business? Message our team directly.
                  </p>
                  <div className="space-y-2">
                    <a
                      href={buildWhatsAppUrl(
                        ZMC_CONTACT.whatsappPrimary,
                        'Hello Zimbabwe Maids Centre, I need assistance from the help desk.',
                      )}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center justify-between rounded-lg bg-zmc-green px-4 py-2.5 text-xs font-semibold text-white hover:bg-zmc-green-hover"
                    >
                      <span>WhatsApp {ZMC_CONTACT.phoneLocal}</span>
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </a>
                    <a
                      href={buildWhatsAppUrl(
                        ZMC_CONTACT.whatsappSecondary,
                        'Hello Zimbabwe Maids Centre, I need assistance from the help desk.',
                      )}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center justify-between rounded-lg border border-zmc-green bg-zmc-surface px-4 py-2.5 text-xs font-semibold text-zmc-green hover:bg-zmc-green-soft"
                    >
                      <span>WhatsApp {ZMC_CONTACT.whatsappSecondaryLocal}</span>
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </a>
                  </div>
                  <p className="text-[11px] text-zmc-ink-muted">{ZMC_CONTACT.hours}</p>
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Sticky Mobile Quick-Action Bar */}
      <nav
        aria-label="Quick actions"
        className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-4 border-t border-zmc-line bg-zmc-surface/95 backdrop-blur-md md:hidden"
      >
        <button
          type="button"
          onClick={() => onNavigate('workers')}
          className="flex flex-col items-center justify-center gap-0.5 py-2 text-[11px] font-medium text-zmc-ink-secondary hover:text-zmc-orange cursor-pointer"
        >
          <Users className="h-4 w-4" aria-hidden="true" />
          <span>Workers</span>
        </button>
        <button
          type="button"
          onClick={() => onNavigate('jobs')}
          className="flex flex-col items-center justify-center gap-0.5 py-2 text-[11px] font-medium text-zmc-ink-secondary hover:text-zmc-green cursor-pointer"
        >
          <Briefcase className="h-4 w-4" aria-hidden="true" />
          <span>Jobs</span>
        </button>
        <button
          type="button"
          onClick={() => onNavigate('services')}
          className="flex flex-col items-center justify-center gap-0.5 py-2 text-[11px] font-medium text-zmc-ink-secondary hover:text-zmc-orange cursor-pointer"
        >
          <Wrench className="h-4 w-4" aria-hidden="true" />
          <span>Services</span>
        </button>
        <a
          href={buildWhatsAppUrl(
            ZMC_CONTACT.whatsappPrimary,
            'Hello Zimbabwe Maids Centre, I need assistance.',
          )}
          target="_blank"
          rel="noopener noreferrer"
          className="flex flex-col items-center justify-center gap-0.5 py-2 text-[11px] font-medium text-zmc-green"
        >
          <MessageCircle className="h-4 w-4" aria-hidden="true" />
          <span>WhatsApp</span>
        </a>
      </nav>

      <PaymentModal
        open={payState.open}
        category={payState.category}
        amount={payState.amount}
        description={payState.description}
        onClose={() => setPayState((prev) => ({...prev, open: false}))}
      />
    </main>
  );
}
