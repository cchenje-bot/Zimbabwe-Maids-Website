import {useEffect, useMemo, useState, type FormEvent} from 'react';
import {
  BadgeCheck,
  Building2,
  CheckCircle2,
  Clock,
  ExternalLink,
  Lock,
  MessageCircle,
  Phone,
  Search,
  ShieldCheck,
  Star,
  Unlock,
  X,
} from 'lucide-react';
import {
  addDoc,
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  where,
} from 'firebase/firestore';
import {db, formatCode, handleFirestoreError, isValidWhatsApp, OperationType} from '../lib/firebase';
import {useAuth} from '../context/AuthContext';
import {
  calculateHomeServiceFee,
  formatDateValue,
  formatMoney,
  safeExternalUrl,
  ZIMBABWE_CITIES,
  ZMC_IMAGES,
} from '../lib/constants';
import {ResilientImage} from '../components/ResilientImage';
import {PaymentModal} from '../components/PaymentModal';
import {SponsoredBanner} from '../components/SponsoredBanner';
import type {ServiceProvider, ServiceProviderContactPrivate} from '../types/zmc';

interface HomeServicesPageProps {
  initialCategory?: string;
  initialCity?: string;
  onOpenAuth: (role?: 'employer' | 'employee' | 'service_provider') => void;
}

function VerificationChecklistStrip({provider}: {provider: ServiceProvider}) {
  const isCompany = provider.supplierType === 'Company';
  const items = [
    {label: 'ID', verified: Boolean(provider.idVerified), submitted: Boolean(provider.idSubmitted)},
    {
      label: 'Police Clearance',
      verified: Boolean(provider.policeClearanceVerified),
      submitted: Boolean(provider.policeClearanceSubmitted),
    },
    ...(isCompany
      ? [
          {
            label: 'Co. Profile',
            verified: Boolean(provider.companyProfileVerified),
            submitted: Boolean(provider.companyProfileSubmitted),
          },
          {
            label: 'Cert. of Inc.',
            verified: Boolean(provider.certificateOfIncVerified),
            submitted: Boolean(provider.certificateOfIncSubmitted),
          },
        ]
      : []),
    {
      label: 'Portfolio',
      verified: Boolean(provider.portfolioVerified),
      submitted: Boolean(provider.portfolioSubmitted),
    },
  ];
  return (
    <div className="mt-3 flex flex-wrap gap-1.5">
      {items.map((item) => (
        <span
          key={item.label}
          className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[10px] font-semibold ${
            item.verified
              ? 'border-zmc-green/35 bg-zmc-green-soft text-zmc-green'
              : item.submitted
                ? 'border-zmc-orange/35 bg-zmc-orange-soft text-zmc-orange'
                : 'border-zmc-line bg-zmc-canvas text-zmc-ink-muted'
          }`}
        >
          {item.verified ? (
            <CheckCircle2 className="h-2.5 w-2.5" aria-hidden="true" />
          ) : (
            <Clock className="h-2.5 w-2.5" aria-hidden="true" />
          )}
          {item.label}
        </span>
      ))}
    </div>
  );
}

export function HomeServicesPage({
  initialCategory = '',
  initialCity = '',
  onOpenAuth,
}: HomeServicesPageProps) {
  const {firebaseUser, profile, settings, categories, hasActiveServiceContactSub} = useAuth();
  const [providers, setProviders] = useState<ServiceProvider[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [city, setCity] = useState(initialCity);
  const [category, setCategory] = useState(initialCategory);
  const [verifiedOnly, setVerifiedOnly] = useState(false);

  const [selected, setSelected] = useState<ServiceProvider | null>(null);
  const [unlockedContact, setUnlockedContact] = useState<ServiceProviderContactPrivate | null>(
    null,
  );
  const [contactLoading, setContactLoading] = useState(false);
  const [contactError, setContactError] = useState('');

  const [location, setLocation] = useState('');
  const [preferredDate, setPreferredDate] = useState('');
  const [customerPhone, setCustomerPhone] = useState(profile?.phone || '');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [bookedCode, setBookedCode] = useState('');
  const [error, setError] = useState('');

  const [payState, setPayState] = useState<{
    open: boolean;
    amount: number;
    description: string;
    relatedEntityId: 'home_services_day' | 'home_services_month';
  }>({
    open: false,
    amount: settings.homeServiceDayPassPrice ?? 5,
    description: '',
    relatedEntityId: 'home_services_day',
  });

  const dayPassPrice = Number(settings.homeServiceDayPassPrice ?? 5);
  const monthPassPrice = Number(settings.homeServiceMonthPassPrice ?? 20);
  const minJobFee = Number(settings.homeServiceMinJobFee ?? 10);
  const commPct = Number(settings.homeServiceCommissionPercent ?? 15);
  const sampleSmallFee = calculateHomeServiceFee(50, commPct, minJobFee);
  const sampleLargeFee = calculateHomeServiceFee(100, commPct, minJobFee);

  useEffect(() => {
    setCategory(initialCategory);
  }, [initialCategory]);

  useEffect(() => {
    setCity(initialCity);
  }, [initialCity]);

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      try {
        const snap = await getDocs(
          query(collection(db, 'serviceProviders'), where('providerCode', '!=', ''), limit(100)),
        );
        if (!active) return;
        const list = snap.docs.map((d) => ({id: d.id, ...d.data()}) as ServiceProvider);
        list.sort((a, b) => Number(Boolean(b.verified)) - Number(Boolean(a.verified)));
        setProviders(list);
      } catch {
        setProviders([]);
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, []);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return providers.filter((p) => {
      if (verifiedOnly && !p.verified) return false;
      if (city && p.city !== city) return false;
      if (category && p.category !== category) return false;
      if (q) {
        const hay = `${p.businessName} ${p.category} ${p.city} ${p.suburb} ${p.description || ''} ${p.portfolioSummary || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [providers, search, city, category, verifiedOnly]);

  const openPassPayment = (plan: 'day' | 'month') => {
    if (!firebaseUser) {
      onOpenAuth('employer');
      return;
    }
    setSelected(null);
    if (plan === 'day') {
      setPayState({
        open: true,
        amount: dayPassPrice,
        description: `Home Services Contact Pass — Valid for 1 day (24 hours)`,
        relatedEntityId: 'home_services_day',
      });
    } else {
      setPayState({
        open: true,
        amount: monthPassPrice,
        description: `Home Services Contact Pass — Valid for 1 month (30 days)`,
        relatedEntityId: 'home_services_month',
      });
    }
  };

  const handleOpenProvider = async (provider: ServiceProvider) => {
    setSelected(provider);
    setUnlockedContact(null);
    setContactError('');
    setBookedCode('');
    setError('');

    if (!firebaseUser || (!hasActiveServiceContactSub && provider.ownerUid !== firebaseUser.uid)) {
      return;
    }

    setContactLoading(true);
    try {
      const snap = await getDoc(doc(db, 'serviceProviderContacts', provider.id));
      if (snap.exists()) {
        setUnlockedContact({id: snap.id, ...snap.data()} as ServiceProviderContactPrivate);
      } else {
        setContactError('This supplier has not yet added their private contact details.');
      }
    } catch {
      setContactError(
        `Your contact access pass is not active yet. Activate the ${formatMoney(dayPassPrice, settings.currency)} (1 day) or ${formatMoney(monthPassPrice, settings.currency)} (1 month) pass to unlock direct supplier contacts.`,
      );
    } finally {
      setContactLoading(false);
    }
  };

  const handleBooking = async (e: FormEvent) => {
    e.preventDefault();
    if (!firebaseUser || !profile || !selected) {
      onOpenAuth('employer');
      return;
    }
    if (!location.trim() || !preferredDate) {
      setError('Please enter your address/suburb and preferred date.');
      return;
    }
    setSubmitting(true);
    setError('');
    const bookingCode = formatCode('SVC');
    const quoted = Number(selected.basePrice) || 0;
    const feeAmount = calculateHomeServiceFee(quoted, commPct, minJobFee);
    try {
      await addDoc(collection(db, 'serviceBookings'), {
        bookingCode,
        providerId: selected.id,
        providerName: selected.businessName,
        providerOwnerUid: selected.ownerUid,
        customerUid: firebaseUser.uid,
        customerName: profile.displayName,
        customerPhone: (customerPhone || profile.phone || '').slice(0, 40),
        serviceCategory: selected.category,
        location: location.trim().slice(0, 160),
        preferredDate,
        notes: notes.slice(0, 500),
        quotedPrice: quoted,
        commissionPercent: commPct,
        minFeeAmount: minJobFee,
        commissionAmount: feeAmount,
        status: 'Quote requested',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setBookedCode(bookingCode);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'serviceBookings');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="grid grid-cols-1 items-center gap-8 border-b border-zmc-line pb-8 lg:grid-cols-12">
        <div className="lg:col-span-7">
          <p className="text-sm font-semibold text-zmc-green">
            ZMC Home Services · Verified &amp; Traceable Suppliers
          </p>
          <h1 className="mt-2 font-display text-3xl font-bold text-zmc-ink sm:text-4xl">
            Trusted Home Maintenance &amp; Deep Cleaning
          </h1>
          <p className="mt-3 max-w-2xl text-sm text-zmc-ink-secondary leading-relaxed sm:text-base">
            For your safety and convenience, every home service supplier submits their{' '}
            <strong className="text-zmc-ink">National ID</strong>,{' '}
            <strong className="text-zmc-ink">Police Clearance</strong>,{' '}
            <strong className="text-zmc-ink">Portfolio</strong>, and (for companies) their{' '}
            <strong className="text-zmc-ink">Company Profile</strong> &amp;{' '}
            <strong className="text-zmc-ink">Certificate of Incorporation</strong> before being
            marked <strong className="text-zmc-green">Verified &amp; Traceable</strong>.
          </p>
          <div className="mt-5 flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => onOpenAuth('service_provider')}
              className="inline-flex items-center rounded-lg bg-zmc-orange px-5 py-2.5 text-sm font-semibold text-white hover:bg-zmc-orange-hover cursor-pointer"
            >
              Register &amp; Submit Verification Docs
            </button>
            <button
              type="button"
              onClick={() => openPassPayment('day')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-zmc-green bg-zmc-surface px-4 py-2.5 text-sm font-semibold text-zmc-green hover:bg-zmc-green-soft cursor-pointer"
            >
              <Unlock className="h-4 w-4" />
              {hasActiveServiceContactSub
                ? `Pass Active (exp ${formatDateValue(profile?.serviceContactSubExpiresAt)})`
                : `Unlock Contacts (${formatMoney(dayPassPrice)}/day or ${formatMoney(monthPassPrice)}/mo)`}
            </button>
          </div>
        </div>
        <div className="lg:col-span-5">
          <div className="overflow-hidden rounded-xl border border-zmc-line">
            <ResilientImage
              src={ZMC_IMAGES.homeServices}
              alt="Clean modern home after professional deep cleaning"
              className="h-56 w-full object-cover"
            />
          </div>
        </div>
      </div>

      {/* Clear Pricing & Verification Policy Cards */}
      <div className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-2">
        <div className="rounded-xl border border-zmc-green/35 bg-zmc-green-soft p-5">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h2 className="font-display text-base font-bold text-zmc-ink flex items-center gap-1.5">
                <Unlock className="h-4 w-4 text-zmc-green" />
                For Clients — Contact Verified Suppliers
              </h2>
              <p className="mt-1 text-xs text-zmc-ink-secondary leading-relaxed">
                Browse verified profiles and portfolios for free. To unlock direct phone, WhatsApp,
                and physical address details of any verified supplier:
              </p>
            </div>
          </div>
          <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <button
              type="button"
              onClick={() => openPassPayment('day')}
              className="flex items-center justify-between rounded-lg border border-zmc-green bg-zmc-surface px-3.5 py-2.5 text-left hover:bg-zmc-green hover:text-white transition-colors group cursor-pointer"
            >
              <div>
                <div className="font-mono text-lg font-bold text-zmc-ink group-hover:text-white tabular-nums">
                  {formatMoney(dayPassPrice, settings.currency)}
                </div>
                <div className="text-[11px] font-semibold text-zmc-green group-hover:text-white/90">
                  Valid for 1 Day (24 hrs)
                </div>
              </div>
              <span className="text-xs font-semibold text-zmc-green group-hover:text-white">
                Get Pass →
              </span>
            </button>
            <button
              type="button"
              onClick={() => openPassPayment('month')}
              className="flex items-center justify-between rounded-lg bg-zmc-green px-3.5 py-2.5 text-left text-white hover:bg-zmc-green-hover transition-colors cursor-pointer"
            >
              <div>
                <div className="font-mono text-lg font-bold tabular-nums">
                  {formatMoney(monthPassPrice, settings.currency)}
                </div>
                <div className="text-[11px] font-semibold text-white/90">
                  Valid for 1 Month (30 days)
                </div>
              </div>
              <span className="text-xs font-semibold">Best Value →</span>
            </button>
          </div>
        </div>

        <div className="rounded-xl border border-zmc-line bg-zmc-canvas p-5">
          <h2 className="font-display text-base font-bold text-zmc-ink flex items-center gap-1.5">
            <ShieldCheck className="h-4 w-4 text-zmc-orange" />
            For Service Providers — Vetting &amp; Job Fees
          </h2>
          <p className="mt-1 text-xs text-zmc-ink-secondary leading-relaxed">
            Service providers pay a{' '}
            <strong className="text-zmc-ink">
              minimum of {formatMoney(minJobFee, settings.currency)} per job
            </strong>{' '}
            booked through ZMC and{' '}
            <strong className="text-zmc-ink">{commPct}% of the invoice</strong> (whichever is
            higher).
          </p>
          <div className="mt-3 rounded-lg border border-zmc-line bg-zmc-surface px-3 py-2 text-xs text-zmc-ink-secondary">
            <strong className="text-zmc-ink">Examples:</strong> On a{' '}
            <span className="font-mono">$50</span> job → pay{' '}
            <span className="font-mono font-bold text-zmc-orange">
              {formatMoney(sampleSmallFee, settings.currency)}
            </span>{' '}
            (minimum fee). On a <span className="font-mono">$100</span> job → pay{' '}
            <span className="font-mono font-bold text-zmc-green">
              {formatMoney(sampleLargeFee, settings.currency)}
            </span>{' '}
            ({commPct}%).
          </div>
          <p className="mt-2.5 text-[11px] text-zmc-ink-muted">
            Mandatory docs: National ID · Police Clearance · Portfolio · Company Profile &amp;
            Certificate of Incorporation (for companies).
          </p>
        </div>
      </div>

      <SponsoredBanner slot="services_top" />

      {/* Category Chips */}
      <div className="mt-6 flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setCategory('')}
          className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
            category === ''
              ? 'border-zmc-ink bg-zmc-ink text-white'
              : 'border-zmc-line bg-zmc-surface text-zmc-ink-secondary hover:bg-zmc-canvas'
          }`}
        >
          All Services
        </button>
        {categories.homeServiceCategories.map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => setCategory(cat)}
            className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
              category === cat
                ? 'border-zmc-orange bg-zmc-orange text-white'
                : 'border-zmc-line bg-zmc-surface text-zmc-ink-secondary hover:border-zmc-orange'
            }`}
          >
            {cat}
          </button>
        ))}
      </div>

      {/* Search, City & Verified Filter */}
      <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-4">
        <div className="relative sm:col-span-2">
          <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-zmc-ink-muted" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search service providers, portfolios, or suburbs..."
            className="w-full rounded-lg border border-zmc-line bg-zmc-surface py-2.5 pl-9 pr-3 text-sm"
          />
        </div>
        <select
          value={city}
          onChange={(e) => setCity(e.target.value)}
          className="rounded-lg border border-zmc-line bg-zmc-surface px-3 py-2.5 text-sm"
        >
          <option value="">All cities</option>
          {ZIMBABWE_CITIES.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
        <label className="flex items-center justify-center gap-2 rounded-lg border border-zmc-line bg-zmc-surface px-3 py-2.5 text-xs font-semibold text-zmc-ink cursor-pointer">
          <input
            type="checkbox"
            checked={verifiedOnly}
            onChange={(e) => setVerifiedOnly(e.target.checked)}
            className="accent-zmc-green"
          />
          <BadgeCheck className="h-4 w-4 text-zmc-green" />
          Verified Only
        </label>
      </div>

      {/* Providers Grid */}
      {loading ? (
        <div className="mt-6 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-64 animate-pulse rounded-xl border border-zmc-line bg-zmc-canvas" />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="mt-8 rounded-xl border border-dashed border-zmc-line bg-zmc-canvas p-12 text-center">
          <p className="font-display text-lg font-semibold text-zmc-ink">
            No service providers match this filter yet
          </p>
          <p className="mt-1 text-sm text-zmc-ink-muted">
            Register as a supplier and submit your verification documents to appear here.
          </p>
        </div>
      ) : (
        <div className="mt-6 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((p) => (
            <article
              key={p.id}
              className="flex flex-col rounded-xl border border-zmc-line bg-zmc-surface p-5"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-xs font-medium text-zmc-green">{p.category}</span>
                    {p.supplierType === 'Company' && (
                      <span className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-zmc-ink-muted">
                        <Building2 className="h-3 w-3" /> Company
                      </span>
                    )}
                  </div>
                  <h2 className="mt-0.5 font-display text-lg font-semibold text-zmc-ink truncate">
                    {p.businessName}
                  </h2>
                </div>
                {p.verified ? (
                  <span className="inline-flex shrink-0 items-center gap-1 rounded-md bg-zmc-green-soft px-2 py-0.5 text-[10px] font-bold text-zmc-green">
                    <BadgeCheck className="h-3.5 w-3.5" />
                    Verified
                  </span>
                ) : (
                  <span className="inline-flex shrink-0 items-center gap-1 rounded-md bg-zmc-orange-soft px-2 py-0.5 text-[10px] font-semibold text-zmc-orange">
                    Pending Vetting
                  </span>
                )}
              </div>

              <p className="mt-1 text-xs text-zmc-ink-muted">
                {p.city} – {p.suburb} · <span className="font-mono">{p.providerCode}</span>
              </p>

              {p.description && (
                <p className="mt-2.5 text-sm text-zmc-ink-secondary line-clamp-2">
                  {p.description}
                </p>
              )}

              <VerificationChecklistStrip provider={p} />

              <div className="mt-auto pt-4 border-t border-zmc-line flex items-center justify-between">
                <div>
                  <div className="font-mono text-base font-bold text-zmc-ink tabular-nums">
                    From {formatMoney(p.basePrice)}
                  </div>
                  <div className="text-xs text-zmc-ink-muted">{p.unit}</div>
                </div>
                <div className="flex items-center gap-1 font-mono text-xs text-zmc-ink-secondary tabular-nums">
                  <Star className="h-3.5 w-3.5 fill-zmc-orange text-zmc-orange" />
                  {(p.ratingAvg ?? 0).toFixed(1)} ({p.reviewCount ?? 0})
                </div>
              </div>
              <button
                type="button"
                onClick={() => void handleOpenProvider(p)}
                className="mt-4 w-full rounded-lg bg-zmc-ink px-4 py-2 text-sm font-semibold text-white hover:bg-zmc-orange cursor-pointer"
              >
                {hasActiveServiceContactSub ? 'View Contact & Book' : 'View Profile & Unlock Contact'}
              </button>
            </article>
          ))}
        </div>
      )}

      {/* Provider Detail, Contact Unlock & Booking Modal */}
      {selected && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-xl border border-zmc-line bg-zmc-surface p-6 shadow-xl space-y-5">
            <div className="flex items-start justify-between gap-4">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="font-display text-2xl font-bold text-zmc-ink">
                    {selected.businessName}
                  </h2>
                  {selected.verified ? (
                    <span className="inline-flex items-center gap-1 rounded-md bg-zmc-green-soft px-2 py-0.5 text-xs font-bold text-zmc-green">
                      <BadgeCheck className="h-3.5 w-3.5" />
                      Verified &amp; Traceable
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 rounded-md bg-zmc-orange-soft px-2 py-0.5 text-xs font-semibold text-zmc-orange">
                      Verification Pending
                    </span>
                  )}
                </div>
                <p className="mt-1 text-xs text-zmc-ink-muted">
                  <span className="font-mono">{selected.providerCode}</span> ·{' '}
                  {selected.supplierType || 'Individual'} · {selected.category} · {selected.city} –{' '}
                  {selected.suburb}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelected(null)}
                aria-label="Close supplier modal"
                className="rounded-lg p-2 text-zmc-ink-muted hover:bg-zmc-canvas cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {selected.description && (
              <p className="text-sm text-zmc-ink-secondary leading-relaxed">{selected.description}</p>
            )}

            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wide text-zmc-ink-muted">
                ZMC Traceability &amp; Document Checks
              </h3>
              <VerificationChecklistStrip provider={selected} />
              {(selected.portfolioSummary || selected.portfolioUrl) && (
                <div className="mt-3 rounded-lg border border-zmc-line bg-zmc-canvas p-3 text-xs text-zmc-ink-secondary space-y-1">
                  <div className="font-semibold text-zmc-ink">Portfolio Summary</div>
                  {selected.portfolioSummary && <p>{selected.portfolioSummary}</p>}
                  {selected.portfolioUrl && (
                    <a
                      href={safeExternalUrl(selected.portfolioUrl)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 font-semibold text-zmc-orange hover:underline"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                      View Portfolio / Past Work
                    </a>
                  )}
                </div>
              )}
            </div>

            {/* Protected Contact Block */}
            <div className="rounded-xl border border-zmc-line bg-zmc-canvas p-5">
              <div className="flex items-center gap-2 text-sm font-semibold text-zmc-ink">
                {unlockedContact ? (
                  <Unlock className="h-4 w-4 text-zmc-green" />
                ) : (
                  <Lock className="h-4 w-4 text-zmc-orange" />
                )}
                Supplier Direct Contact Details
              </div>

              {contactLoading ? (
                <p className="mt-2 text-xs text-zmc-ink-muted">Checking pass access...</p>
              ) : unlockedContact ? (
                <div className="mt-3 space-y-2 text-sm">
                  <div className="flex items-center justify-between">
                    <span className="text-zmc-ink-muted">Contact Person</span>
                    <span className="font-semibold text-zmc-ink">{unlockedContact.contactName}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-zmc-ink-muted">Phone</span>
                    <span className="font-mono font-semibold text-zmc-ink tabular-nums">
                      {unlockedContact.phone}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-zmc-ink-muted">WhatsApp</span>
                    <span className="font-mono font-semibold text-zmc-ink tabular-nums">
                      {unlockedContact.whatsapp}
                    </span>
                  </div>
                  {unlockedContact.physicalAddress && (
                    <div className="flex items-start justify-between gap-4">
                      <span className="text-zmc-ink-muted shrink-0">Address</span>
                      <span className="text-right text-xs text-zmc-ink">
                        {unlockedContact.physicalAddress}
                      </span>
                    </div>
                  )}
                  <div className="flex flex-wrap gap-2 pt-2">
                    <a
                      href={`tel:${unlockedContact.phone}`}
                      className="inline-flex items-center gap-2 rounded-lg bg-zmc-ink px-4 py-2 text-xs font-semibold text-white"
                    >
                      <Phone className="h-3.5 w-3.5" />
                      Call Supplier
                    </a>
                    <a
                      href={`https://wa.me/${isValidWhatsApp(unlockedContact.whatsapp)}?text=${encodeURIComponent(
                        `Hello ${unlockedContact.contactName}, I found ${selected.businessName} (${selected.providerCode}) on Zimbabwe Maids Centre Home Services.`,
                      )}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-2 rounded-lg bg-zmc-green px-4 py-2 text-xs font-semibold text-white"
                    >
                      <MessageCircle className="h-3.5 w-3.5" />
                      WhatsApp Supplier
                    </a>
                  </div>
                </div>
              ) : (
                <div className="mt-2 space-y-3">
                  <p className="text-xs text-zmc-ink-secondary leading-relaxed">
                    {contactError ||
                      `For safety and traceability, supplier phone numbers, WhatsApp, and physical addresses are locked until you activate a contact pass: ${formatMoney(dayPassPrice, settings.currency)} valid for 1 day, or ${formatMoney(monthPassPrice, settings.currency)} valid for 1 month.`}
                  </p>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    <button
                      type="button"
                      onClick={() => openPassPayment('day')}
                      className="rounded-lg border border-zmc-green bg-zmc-surface px-4 py-2.5 text-xs font-semibold text-zmc-green hover:bg-zmc-green hover:text-white cursor-pointer"
                    >
                      {firebaseUser
                        ? `Pay ${formatMoney(dayPassPrice, settings.currency)} · 1-Day Access`
                        : `Sign In · ${formatMoney(dayPassPrice, settings.currency)} / Day`}
                    </button>
                    <button
                      type="button"
                      onClick={() => openPassPayment('month')}
                      className="rounded-lg bg-zmc-green px-4 py-2.5 text-xs font-semibold text-white hover:bg-zmc-green-hover cursor-pointer"
                    >
                      {firebaseUser
                        ? `Pay ${formatMoney(monthPassPrice, settings.currency)} · 1-Month Access`
                        : `Sign In · ${formatMoney(monthPassPrice, settings.currency)} / Month`}
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Quote Request Form */}
            <div className="border-t border-zmc-line pt-4">
              <h3 className="font-display text-lg font-semibold text-zmc-ink">
                Request Official Quote / Book via ZMC
              </h3>
              <p className="text-xs text-zmc-ink-muted">
                Starting from {formatMoney(selected.basePrice)} ({selected.unit}). Suppliers pay
                min {formatMoney(minJobFee)}/job &amp; {commPct}% of the invoice.
              </p>

              {bookedCode ? (
                <div className="mt-4 rounded-lg border border-zmc-green/30 bg-zmc-green-soft p-4">
                  <div className="flex items-center gap-2 font-semibold text-zmc-green text-sm">
                    <CheckCircle2 className="h-4 w-4" />
                    Quote Request Sent ({bookedCode})
                  </div>
                  <p className="mt-1 text-xs text-zmc-ink-secondary">
                    Track quotations and booking status inside your Dashboard.
                  </p>
                </div>
              ) : (
                <form onSubmit={handleBooking} className="mt-3 space-y-3">
                  <div>
                    <label htmlFor="svc-loc" className="block text-xs font-medium text-zmc-ink">
                      Property Suburb &amp; Address
                    </label>
                    <input
                      id="svc-loc"
                      required
                      value={location}
                      onChange={(e) => setLocation(e.target.value)}
                      placeholder="e.g. Mt Pleasant, Harare"
                      className="mt-1 w-full rounded-lg border border-zmc-line px-3 py-2 text-sm"
                    />
                  </div>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label htmlFor="svc-date" className="block text-xs font-medium text-zmc-ink">
                        Preferred Date
                      </label>
                      <input
                        id="svc-date"
                        type="date"
                        required
                        value={preferredDate}
                        onChange={(e) => setPreferredDate(e.target.value)}
                        className="mt-1 w-full rounded-lg border border-zmc-line px-3 py-2 text-sm"
                      />
                    </div>
                    <div>
                      <label htmlFor="svc-phone" className="block text-xs font-medium text-zmc-ink">
                        Contact Phone
                      </label>
                      <input
                        id="svc-phone"
                        type="tel"
                        value={customerPhone}
                        onChange={(e) => setCustomerPhone(e.target.value)}
                        placeholder="+263 77..."
                        className="mt-1 w-full rounded-lg border border-zmc-line px-3 py-2 text-sm"
                      />
                    </div>
                  </div>
                  <div>
                    <label htmlFor="svc-notes" className="block text-xs font-medium text-zmc-ink">
                      Scope / Details
                    </label>
                    <textarea
                      id="svc-notes"
                      rows={2}
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      placeholder="Describe property size, work needed, or materials..."
                      className="mt-1 w-full rounded-lg border border-zmc-line p-2.5 text-sm"
                    />
                  </div>
                  {error && <p className="text-xs text-red-600">{error}</p>}
                  <button
                    type="submit"
                    disabled={submitting}
                    className="flex min-h-10 w-full items-center justify-center rounded-lg bg-zmc-orange px-4 py-2 text-sm font-semibold text-white hover:bg-zmc-orange-hover cursor-pointer"
                  >
                    {submitting ? 'Sending...' : 'Request Quotation'}
                  </button>
                </form>
              )}
            </div>
          </div>
        </div>
      )}

      <PaymentModal
        open={payState.open}
        category="Home services booking"
        amount={payState.amount}
        description={payState.description}
        relatedEntityId={payState.relatedEntityId}
        onClose={() => setPayState((prev) => ({...prev, open: false}))}
      />
    </main>
  );
}
