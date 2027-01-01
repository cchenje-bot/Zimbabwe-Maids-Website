import {useEffect, useMemo, useState} from 'react';
import {
  BadgeCheck,
  Lock,
  MessageCircle,
  Phone,
  Search,
  Star,
  Unlock,
  X,
} from 'lucide-react';
import {collection, doc, getDoc, getDocs, limit, query, where} from 'firebase/firestore';
import {db, isValidWhatsApp} from '../lib/firebase';
import {useAuth} from '../context/AuthContext';
import {
  ACCOMMODATION_TYPES,
  AVAILABILITY_STATUSES,
  formatMoney,
  ZIMBABWE_CITIES,
  ZMC_IMAGES,
} from '../lib/constants';
import {ResilientImage} from '../components/ResilientImage';
import {PaymentModal} from '../components/PaymentModal';
import {SponsoredBanner} from '../components/SponsoredBanner';
import {WhatsAppProfileWidget} from '../components/WhatsAppChatWidget';
import type {EmployeeContactPrivate, EmployeePublic} from '../types/zmc';

interface FindWorkersPageProps {
  initialCategory?: string;
  initialCity?: string;
  onOpenAuth: (role?: 'employer' | 'employee' | 'service_provider') => void;
}

export function FindWorkersPage({
  initialCategory = '',
  initialCity = '',
  onOpenAuth,
}: FindWorkersPageProps) {
  const {firebaseUser, hasActiveEmployerSub, isAnyAdmin, settings, categories} = useAuth();
  const [workers, setWorkers] = useState<EmployeePublic[]>([]);
  const [loading, setLoading] = useState(true);

  const [searchText, setSearchText] = useState('');
  const [city, setCity] = useState(initialCity);
  const [category, setCategory] = useState(initialCategory);
  const [accommodation, setAccommodation] = useState('');
  const [availability, setAvailability] = useState('');
  const [verifiedOnly, setVerifiedOnly] = useState(false);

  const [selected, setSelected] = useState<EmployeePublic | null>(null);
  const [unlockedContact, setUnlockedContact] = useState<EmployeeContactPrivate | null>(null);
  const [contactLoading, setContactLoading] = useState(false);
  const [contactError, setContactError] = useState('');
  const [payOpen, setPayOpen] = useState(false);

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
          query(collection(db, 'employees'), where('availabilityStatus', '!=', ''), limit(100)),
        );
        if (!active) return;
        const rows = snap.docs.map((d) => ({id: d.id, ...d.data()}) as EmployeePublic);
        rows.sort((a, b) => Number(b.isFeatured) - Number(a.isFeatured));
        setWorkers(rows);
      } catch {
        setWorkers([]);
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
    const q = searchText.trim().toLowerCase();
    return workers.filter((w) => {
      if (city && w.city !== city) return false;
      if (category && w.category !== category) return false;
      if (accommodation && !(w.accommodation || '').includes(accommodation.split(' / ')[0]))
        return false;
      if (availability && w.availabilityStatus !== availability) return false;
      if (verifiedOnly && w.verificationStatus === 'Unverified') return false;
      if (q) {
        const hay = `${w.displayName} ${w.employeeCode} ${w.suburb} ${w.city} ${w.category} ${w.skills || ''} ${w.languages || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [workers, searchText, city, category, accommodation, availability, verifiedOnly]);

  const handleOpenWorker = async (worker: EmployeePublic) => {
    setSelected(worker);
    setUnlockedContact(null);
    setContactError('');

    const canAttemptRead =
      firebaseUser && (hasActiveEmployerSub || isAnyAdmin || worker.ownerUid === firebaseUser.uid);
    if (!canAttemptRead) return;

    setContactLoading(true);
    try {
      const contactSnap = await getDoc(doc(db, 'employeeContacts', worker.id));
      if (contactSnap.exists()) {
        setUnlockedContact({
          id: contactSnap.id,
          ...contactSnap.data(),
        } as EmployeeContactPrivate);
      } else {
        setContactError('No direct contact record has been uploaded for this profile yet.');
      }
    } catch {
      setContactError(
        'Access denied by database security rules. An active employer contact subscription is required.',
      );
    } finally {
      setContactLoading(false);
    }
  };

  return (
    <main className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-zmc-line pb-6">
        <div>
          <h1 className="font-display text-3xl font-bold text-zmc-ink">
            Find Domestic Workers
          </h1>
          <p className="mt-1 text-sm text-zmc-ink-muted">
            Browse verified public profiles for free. Phone and WhatsApp contacts unlock with the{' '}
            <strong className="text-zmc-ink">
              {formatMoney(settings.employerSubPrice, settings.currency)} viewing fee
            </strong>
            , which is{' '}
            <strong className="text-zmc-ink">
              deducted from your {settings.placementFeePercent}% placement fee
            </strong>{' '}
            when you hire (pay balance after hire).
          </p>
        </div>
        {!hasActiveEmployerSub && (
          <button
            type="button"
            onClick={() => (firebaseUser ? setPayOpen(true) : onOpenAuth('employer'))}
            className="inline-flex items-center gap-2 rounded-lg bg-zmc-orange px-4 py-2.5 text-sm font-semibold text-white hover:bg-zmc-orange-hover cursor-pointer"
          >
            <Unlock className="h-4 w-4" aria-hidden="true" />
            Pay {formatMoney(settings.employerSubPrice, settings.currency)} to View Contacts
          </button>
        )}
      </div>

      <SponsoredBanner slot="workers_top" />

      {/* Filters */}
      <div className="mt-6 grid grid-cols-1 gap-3 rounded-xl border border-zmc-line bg-zmc-canvas p-4 sm:grid-cols-2 lg:grid-cols-6">
        <div className="relative lg:col-span-2">
          <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-zmc-ink-muted" />
          <input
            type="text"
            value={searchText}
            onChange={(e) => setSearchText(e.target.value)}
            placeholder="Search name, suburb, skill, ID..."
            aria-label="Search workers"
            className="w-full rounded-lg border border-zmc-line bg-zmc-surface py-2.5 pl-9 pr-3 text-sm text-zmc-ink"
          />
        </div>
        <select
          value={city}
          onChange={(e) => setCity(e.target.value)}
          aria-label="Filter by city"
          className="rounded-lg border border-zmc-line bg-zmc-surface px-3 py-2.5 text-sm text-zmc-ink"
        >
          <option value="">All cities</option>
          {ZIMBABWE_CITIES.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
        <select
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          aria-label="Filter by category"
          className="rounded-lg border border-zmc-line bg-zmc-surface px-3 py-2.5 text-sm text-zmc-ink"
        >
          <option value="">All categories</option>
          {categories.domesticCategories.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
        <select
          value={accommodation}
          onChange={(e) => setAccommodation(e.target.value)}
          aria-label="Filter by accommodation"
          className="rounded-lg border border-zmc-line bg-zmc-surface px-3 py-2.5 text-sm text-zmc-ink"
        >
          <option value="">Any arrangement</option>
          {ACCOMMODATION_TYPES.map((a) => (
            <option key={a} value={a}>
              {a}
            </option>
          ))}
        </select>
        <select
          value={availability}
          onChange={(e) => setAvailability(e.target.value)}
          aria-label="Filter by availability"
          className="rounded-lg border border-zmc-line bg-zmc-surface px-3 py-2.5 text-sm text-zmc-ink"
        >
          <option value="">Any availability</option>
          {AVAILABILITY_STATUSES.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-3 text-sm">
        <label className="inline-flex items-center gap-2 text-zmc-ink-secondary cursor-pointer">
          <input
            type="checkbox"
            checked={verifiedOnly}
            onChange={(e) => setVerifiedOnly(e.target.checked)}
            className="h-4 w-4 rounded accent-zmc-green"
          />
          Verified profiles only
        </label>
        <span className="font-mono text-xs text-zmc-ink-muted tabular-nums">
          {filtered.length} candidate{filtered.length === 1 ? '' : 's'} shown
        </span>
      </div>

      {/* Results */}
      {loading ? (
        <div className="mt-6 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-72 animate-pulse rounded-xl border border-zmc-line bg-zmc-canvas" />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="mt-8 rounded-xl border border-dashed border-zmc-line bg-zmc-canvas p-12 text-center">
          <p className="font-display text-lg font-semibold text-zmc-ink">
            No matching domestic workers found
          </p>
          <p className="mt-1 text-sm text-zmc-ink-muted">
            Try clearing one of your filters or check back as new candidates register.
          </p>
        </div>
      ) : (
        <div className="mt-6 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((emp) => (
            <article
              key={emp.id}
              className="flex flex-col overflow-hidden rounded-xl border border-zmc-line bg-zmc-surface"
            >
              <div className="flex gap-4 p-5">
                <div className="h-20 w-20 shrink-0 overflow-hidden rounded-lg bg-zmc-canvas">
                  <ResilientImage
                    src={emp.photoUrl || ZMC_IMAGES.housekeeper}
                    alt={emp.displayName}
                    className="h-full w-full object-cover object-top"
                    fallbackTitle={emp.displayName}
                  />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-start justify-between gap-2">
                    <h2 className="font-display text-lg font-semibold text-zmc-ink truncate">
                      {emp.displayName}
                    </h2>
                    {emp.isFeatured && (
                      <span className="text-[11px] font-semibold text-zmc-orange shrink-0">
                        Featured
                      </span>
                    )}
                  </div>
                  <p className="text-xs font-mono text-zmc-ink-muted">{emp.employeeCode}</p>
                  <p className="mt-1 text-sm text-zmc-ink-secondary">
                    {emp.category} · Age {emp.age}
                  </p>
                  <p className="text-xs text-zmc-ink-muted">
                    {emp.city} – {emp.suburb}
                  </p>
                </div>
              </div>

              <div className="border-t border-zmc-line bg-zmc-canvas/60 px-5 py-3 text-xs text-zmc-ink-secondary space-y-1.5">
                <div className="flex items-center justify-between">
                  <span>Experience</span>
                  <span className="font-semibold text-zmc-ink tabular-nums">
                    {emp.experienceYears} years
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span>Preferred Salary</span>
                  <span className="font-mono font-semibold text-zmc-ink tabular-nums">
                    {formatMoney(emp.preferredSalaryMin || 0)}
                    {emp.preferredSalaryMax ? `–${formatMoney(emp.preferredSalaryMax)}` : ''}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span>Availability</span>
                  <span className="font-medium text-zmc-green">{emp.availabilityStatus}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1">
                    <BadgeCheck
                      className={`h-3.5 w-3.5 ${
                        emp.verificationStatus !== 'Unverified'
                          ? 'text-zmc-green'
                          : 'text-zmc-ink-muted'
                      }`}
                    />
                    {emp.verificationStatus}
                  </span>
                  <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                    <Star className="h-3 w-3 fill-zmc-orange text-zmc-orange" />
                    {(emp.ratingAvg ?? 0).toFixed(1)} ({emp.reviewCount ?? 0})
                  </span>
                </div>
              </div>

              <div className="mt-auto p-4 pt-3">
                <button
                  type="button"
                  onClick={() => void handleOpenWorker(emp)}
                  className="flex min-h-10 w-full items-center justify-center gap-2 rounded-lg bg-zmc-ink px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-zmc-orange cursor-pointer"
                >
                  {hasActiveEmployerSub ? 'View Profile & Contact' : 'View Profile'}
                </button>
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

      {/* Profile Detail Modal */}
      {selected && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-xl border border-zmc-line bg-zmc-surface p-6 shadow-xl">
            <div className="flex items-start justify-between gap-4">
              <div className="flex items-center gap-4">
                <div className="h-20 w-20 shrink-0 overflow-hidden rounded-lg bg-zmc-canvas">
                  <ResilientImage
                    src={selected.photoUrl || ZMC_IMAGES.housekeeper}
                    alt={selected.displayName}
                    className="h-full w-full object-cover object-top"
                  />
                </div>
                <div>
                  <h2 className="font-display text-2xl font-bold text-zmc-ink">
                    {selected.displayName}
                  </h2>
                  <p className="font-mono text-xs text-zmc-ink-muted">{selected.employeeCode}</p>
                  <p className="mt-1 text-sm text-zmc-ink-secondary">
                    {selected.category} · {selected.city} – {selected.suburb}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelected(null)}
                aria-label="Close profile"
                className="rounded-lg p-2 text-zmc-ink-muted hover:bg-zmc-canvas cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-5 grid grid-cols-2 gap-4 rounded-lg border border-zmc-line bg-zmc-canvas p-4 text-sm sm:grid-cols-4">
              <div>
                <div className="text-xs text-zmc-ink-muted">Age</div>
                <div className="font-semibold tabular-nums">{selected.age}</div>
              </div>
              <div>
                <div className="text-xs text-zmc-ink-muted">Experience</div>
                <div className="font-semibold tabular-nums">{selected.experienceYears} years</div>
              </div>
              <div>
                <div className="text-xs text-zmc-ink-muted">Preferred Salary</div>
                <div className="font-mono font-semibold tabular-nums">
                  {formatMoney(selected.preferredSalaryMin || 0)}
                  {selected.preferredSalaryMax ? `–${formatMoney(selected.preferredSalaryMax)}` : ''}
                </div>
              </div>
              <div>
                <div className="text-xs text-zmc-ink-muted">Verification</div>
                <div className="font-semibold text-zmc-green">{selected.verificationStatus}</div>
              </div>
            </div>

            <div className="mt-5 space-y-3 text-sm text-zmc-ink-secondary">
              {selected.bio && <p className="leading-relaxed">{selected.bio}</p>}
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 pt-2 border-t border-zmc-line">
                <div>
                  <span className="font-semibold text-zmc-ink">Arrangement:</span>{' '}
                  {selected.arrangement || 'Full-time'}
                </div>
                <div>
                  <span className="font-semibold text-zmc-ink">Accommodation:</span>{' '}
                  {selected.accommodation || 'Live-in or Live-out'}
                </div>
                <div>
                  <span className="font-semibold text-zmc-ink">Languages:</span>{' '}
                  {selected.languages || 'English, Shona'}
                </div>
                <div>
                  <span className="font-semibold text-zmc-ink">Availability:</span>{' '}
                  <span className="text-zmc-green font-medium">{selected.availabilityStatus}</span>
                </div>
              </div>
              {selected.skills && (
                <div className="pt-2 border-t border-zmc-line">
                  <span className="font-semibold text-zmc-ink">Skills:</span> {selected.skills}
                </div>
              )}
              {selected.qualifications && (
                <div>
                  <span className="font-semibold text-zmc-ink">Qualifications:</span>{' '}
                  {selected.qualifications}
                </div>
              )}
            </div>

            {/* Protected Contact Block */}
            <div className="mt-6 rounded-xl border border-zmc-line bg-zmc-canvas p-5">
              <div className="flex items-center gap-2 text-sm font-semibold text-zmc-ink">
                {unlockedContact ? (
                  <Unlock className="h-4 w-4 text-zmc-green" />
                ) : (
                  <Lock className="h-4 w-4 text-zmc-orange" />
                )}
                Protected Contact Details
              </div>

              {contactLoading ? (
                <p className="mt-2 text-sm text-zmc-ink-muted">Checking database access...</p>
              ) : unlockedContact ? (
                <div className="mt-3 space-y-2 text-sm">
                  <div className="flex items-center justify-between">
                    <span className="text-zmc-ink-muted">Full Name</span>
                    <span className="font-semibold text-zmc-ink">{unlockedContact.fullName}</span>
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
                  {unlockedContact.referencesText && (
                    <div className="pt-2 border-t border-zmc-line text-xs text-zmc-ink-secondary">
                      <strong>References:</strong> {unlockedContact.referencesText}
                    </div>
                  )}
                  <div className="mt-3 flex flex-wrap gap-2 pt-2">
                    <a
                      href={`tel:${unlockedContact.phone}`}
                      className="inline-flex items-center gap-2 rounded-lg bg-zmc-ink px-4 py-2 text-xs font-semibold text-white"
                    >
                      <Phone className="h-3.5 w-3.5" />
                      Call Candidate
                    </a>
                    <a
                      href={`https://wa.me/${isValidWhatsApp(unlockedContact.whatsapp)}?text=${encodeURIComponent(
                        `Hello ${unlockedContact.fullName}, I found your profile (${selected.employeeCode}) on Zimbabwe Maids Centre.`,
                      )}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-2 rounded-lg bg-zmc-green px-4 py-2 text-xs font-semibold text-white"
                    >
                      <MessageCircle className="h-3.5 w-3.5" />
                      Open WhatsApp
                    </a>
                  </div>
                </div>
              ) : (
                <div className="mt-2">
                  <p className="text-sm text-zmc-ink-secondary">
                    {contactError ||
                      `Phone numbers, WhatsApp, and references are locked for privacy. Pay the ${formatMoney(
                        settings.employerSubPrice,
                        settings.currency,
                      )} profile viewing fee (${settings.subscriptionDays}-day access) — this is deducted in full from your ${settings.placementFeePercent}% placement fee when you hire, so you only pay the remaining balance after hire.`}
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setSelected(null);
                      if (firebaseUser) setPayOpen(true);
                      else onOpenAuth('employer');
                    }}
                    className="mt-4 inline-flex items-center gap-2 rounded-lg bg-zmc-orange px-4 py-2.5 text-sm font-semibold text-white hover:bg-zmc-orange-hover cursor-pointer"
                  >
                    <Unlock className="h-4 w-4" />
                    {firebaseUser
                      ? `Pay ${formatMoney(settings.employerSubPrice, settings.currency)} to View Contacts`
                      : 'Sign In to View Contacts'}
                  </button>
                </div>
              )}
            </div>

            <WhatsAppProfileWidget
              key={selected.id}
              employeeCode={selected.employeeCode}
              displayName={selected.displayName}
              category={selected.category}
              city={selected.city}
              variant="panel"
            />
          </div>
        </div>
      )}

      <PaymentModal
        open={payOpen}
        category="Employer subscription"
        amount={settings.employerSubPrice}
        description={`Profile Viewing Fee (${settings.subscriptionDays} days) — deducted from ${settings.placementFeePercent}% placement fee upon hire`}
        onClose={() => setPayOpen(false)}
      />
    </main>
  );
}
