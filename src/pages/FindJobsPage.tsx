import {useEffect, useMemo, useState, type FormEvent} from 'react';
import {CheckCircle2, Search, X} from 'lucide-react';
import {addDoc, collection, getDocs, limit, query, serverTimestamp, where} from 'firebase/firestore';
import {db, handleFirestoreError, OperationType} from '../lib/firebase';
import {useAuth} from '../context/AuthContext';
import {
  ACCOMMODATION_TYPES,
  EMPLOYMENT_TYPES,
  formatMoney,
  ZIMBABWE_CITIES,
} from '../lib/constants';
import {PaymentModal} from '../components/PaymentModal';
import {SponsoredBanner} from '../components/SponsoredBanner';
import type {Job} from '../types/zmc';

interface FindJobsPageProps {
  initialCategory?: string;
  initialCity?: string;
  onOpenAuth: (role?: 'employer' | 'employee' | 'service_provider') => void;
}

export function FindJobsPage({
  initialCategory = '',
  initialCity = '',
  onOpenAuth,
}: FindJobsPageProps) {
  const {firebaseUser, profile, settings, categories} = useAuth();
  const [jobs, setJobs] = useState<Job[]>([]);
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState('');
  const [city, setCity] = useState(initialCity);
  const [category, setCategory] = useState(initialCategory);
  const [employmentType, setEmploymentType] = useState('');
  const [accommodationType, setAccommodationType] = useState('');

  const [applyingJob, setApplyingJob] = useState<Job | null>(null);
  const [message, setMessage] = useState('');
  const [paymentRef, setPaymentRef] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submittedJobId, setSubmittedJobId] = useState('');
  const [error, setError] = useState('');
  const [payOpen, setPayOpen] = useState(false);

  useEffect(() => {
    setCategory(initialCategory);
  }, [initialCategory]);

  useEffect(() => {
    setCity(initialCity);
  }, [initialCity]);

  useEffect(() => {
    let active = true;
    async function loadJobs() {
      setLoading(true);
      try {
        const snap = await getDocs(
          query(collection(db, 'jobs'), where('status', '!=', 'Cancelled'), limit(100)),
        );
        if (!active) return;
        setJobs(snap.docs.map((d) => ({id: d.id, ...d.data()}) as Job));
      } catch {
        setJobs([]);
      } finally {
        if (active) setLoading(false);
      }
    }
    void loadJobs();
    return () => {
      active = false;
    };
  }, []);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return jobs.filter((job) => {
      if (city && job.city !== city) return false;
      if (category && job.category !== category) return false;
      if (employmentType && job.employmentType !== employmentType) return false;
      if (accommodationType && job.accommodationType !== accommodationType) return false;
      if (q) {
        const hay = `${job.title} ${job.suburb} ${job.city} ${job.category} ${job.skillsRequired || ''} ${job.employerName}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [jobs, search, city, category, employmentType, accommodationType]);

  const handleApplySubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!firebaseUser || !profile || !applyingJob) {
      onOpenAuth('employee');
      return;
    }
    if (!message.trim()) {
      setError('Please include a short cover message describing your experience.');
      return;
    }
    setSubmitting(true);
    setError('');
    try {
      await addDoc(collection(db, 'applications'), {
        jobId: applyingJob.id,
        jobTitle: applyingJob.title,
        employerUid: applyingJob.ownerUid,
        employeeUid: firebaseUser.uid,
        employeeCode: profile.accountCode || 'ZMC-EMP',
        employeeName: profile.displayName,
        message: message.trim().slice(0, 800),
        feeAmount: Number(settings.jobApplicationFee),
        paymentStatus: settings.jobApplicationFee === 0 ? 'waived' : 'pending',
        paymentRef: paymentRef.trim().slice(0, 120),
        status: 'Submitted',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setSubmittedJobId(applyingJob.id);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'applications');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-zmc-line pb-6">
        <div>
          <h1 className="font-display text-3xl font-bold text-zmc-ink">Find Jobs</h1>
          <p className="mt-1 text-sm text-zmc-ink-muted">
            Browsing jobs is free. Application fee is currently{' '}
            <strong className="font-mono text-zmc-ink">
              {formatMoney(settings.jobApplicationFee, settings.currency)}
            </strong>{' '}
            per application (or {formatMoney(settings.applicationPackagePrice, settings.currency)} for{' '}
            {settings.applicationPackageCount} applications).
          </p>
        </div>
        {firebaseUser && settings.jobApplicationFee > 0 && (
          <button
            type="button"
            onClick={() => setPayOpen(true)}
            className="rounded-lg border border-zmc-green bg-zmc-green-soft px-4 py-2 text-sm font-semibold text-zmc-green hover:bg-zmc-green hover:text-white cursor-pointer"
          >
            Buy {settings.applicationPackageCount}-Application Pack (
            {formatMoney(settings.applicationPackagePrice, settings.currency)})
          </button>
        )}
      </div>

      <SponsoredBanner slot="jobs_top" />

      {/* Filters */}
      <div className="mt-6 grid grid-cols-1 gap-3 rounded-xl border border-zmc-line bg-zmc-canvas p-4 sm:grid-cols-2 lg:grid-cols-5">
        <div className="relative lg:col-span-1">
          <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-zmc-ink-muted" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search vacancies..."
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
        <select
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          className="rounded-lg border border-zmc-line bg-zmc-surface px-3 py-2.5 text-sm"
        >
          <option value="">All categories</option>
          {categories.domesticCategories.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
        <select
          value={employmentType}
          onChange={(e) => setEmploymentType(e.target.value)}
          className="rounded-lg border border-zmc-line bg-zmc-surface px-3 py-2.5 text-sm"
        >
          <option value="">All types</option>
          {EMPLOYMENT_TYPES.map((t) => (
            <option key={t} value={t}>
              {t}
            </option>
          ))}
        </select>
        <select
          value={accommodationType}
          onChange={(e) => setAccommodationType(e.target.value)}
          className="rounded-lg border border-zmc-line bg-zmc-surface px-3 py-2.5 text-sm"
        >
          <option value="">Any accommodation</option>
          {ACCOMMODATION_TYPES.map((a) => (
            <option key={a} value={a}>
              {a}
            </option>
          ))}
        </select>
      </div>

      {loading ? (
        <div className="mt-6 space-y-4">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-32 animate-pulse rounded-xl border border-zmc-line bg-zmc-canvas" />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="mt-8 rounded-xl border border-dashed border-zmc-line bg-zmc-canvas p-12 text-center">
          <p className="font-display text-lg font-semibold text-zmc-ink">No matching jobs found</p>
          <p className="mt-1 text-sm text-zmc-ink-muted">
            Adjust your filters or check back shortly for newly posted roles.
          </p>
        </div>
      ) : (
        <div className="mt-6 space-y-4">
          {filtered.map((job) => (
            <article
              key={job.id}
              className="rounded-xl border border-zmc-line bg-zmc-surface p-6 transition-colors hover:border-zmc-orange"
            >
              <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
                <div>
                  <div className="flex flex-wrap items-center gap-2 text-xs text-zmc-ink-muted">
                    <span className="font-mono">{job.jobCode}</span>
                    <span>·</span>
                    <span>{job.category}</span>
                    <span>·</span>
                    <span className="font-medium text-zmc-green">{job.status}</span>
                  </div>
                  <h2 className="mt-1 font-display text-xl font-semibold text-zmc-ink">
                    {job.title}
                  </h2>
                  <p className="mt-1 text-sm text-zmc-ink-secondary">
                    {job.city} – {job.suburb} · {job.employmentType} · {job.accommodationType}
                  </p>
                  {job.skillsRequired && (
                    <p className="mt-2 text-sm text-zmc-ink-muted">{job.skillsRequired}</p>
                  )}
                  <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-zmc-ink-muted">
                    {job.workingHours && <span>Hours: {job.workingHours}</span>}
                    {job.offDays && <span>Off days: {job.offDays}</span>}
                    {job.bedrooms !== undefined && <span>{job.bedrooms} bedrooms</span>}
                    {job.children !== undefined && <span>{job.children} children</span>}
                    {job.startDate && <span>Start: {job.startDate}</span>}
                  </div>
                </div>
                <div className="flex flex-col items-start gap-3 sm:items-end shrink-0">
                  <div className="font-mono text-xl font-bold text-zmc-ink tabular-nums">
                    {formatMoney(job.salaryMin)}
                    {job.salaryMax ? `–${formatMoney(job.salaryMax)}` : ''}
                    <span className="text-xs font-normal text-zmc-ink-muted"> / mo</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      if (!firebaseUser) {
                        onOpenAuth('employee');
                        return;
                      }
                      setSubmittedJobId('');
                      setError('');
                      setMessage('');
                      setPaymentRef('');
                      setApplyingJob(job);
                    }}
                    className="rounded-lg bg-zmc-green px-5 py-2 text-sm font-semibold text-white hover:bg-zmc-green-hover cursor-pointer"
                  >
                    Apply Now
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      {/* Apply Modal */}
      {applyingJob && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-lg rounded-xl border border-zmc-line bg-zmc-surface p-6 shadow-xl">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 className="font-display text-xl font-semibold text-zmc-ink">
                  Apply for {applyingJob.title}
                </h2>
                <p className="mt-1 text-sm text-zmc-ink-muted">
                  {applyingJob.city} – {applyingJob.suburb} · Fee:{' '}
                  <strong className="font-mono text-zmc-ink">
                    {formatMoney(settings.jobApplicationFee, settings.currency)}
                  </strong>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setApplyingJob(null)}
                aria-label="Close application form"
                className="rounded-lg p-2 text-zmc-ink-muted hover:bg-zmc-canvas cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {submittedJobId === applyingJob.id ? (
              <div className="mt-5 rounded-lg border border-zmc-green/30 bg-zmc-green-soft p-5">
                <div className="flex items-center gap-2 font-semibold text-zmc-green">
                  <CheckCircle2 className="h-5 w-5" />
                  Application Submitted
                </div>
                <p className="mt-2 text-sm text-zmc-ink-secondary">
                  Track your status and payment verification inside your Dashboard.
                </p>
                <button
                  type="button"
                  onClick={() => setApplyingJob(null)}
                  className="mt-4 w-full rounded-lg bg-zmc-ink px-4 py-2 text-sm font-semibold text-white cursor-pointer"
                >
                  Close
                </button>
              </div>
            ) : (
              <form onSubmit={handleApplySubmit} className="mt-5 space-y-4">
                <div>
                  <label htmlFor="app-msg" className="block text-sm font-medium text-zmc-ink">
                    Why are you a strong match?
                  </label>
                  <textarea
                    id="app-msg"
                    required
                    rows={4}
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    placeholder="Share your years of experience, references, and availability..."
                    className="mt-1 w-full rounded-lg border border-zmc-line p-3 text-sm"
                  />
                </div>
                {settings.jobApplicationFee > 0 && (
                  <div>
                    <label htmlFor="app-ref" className="block text-sm font-medium text-zmc-ink">
                      EcoCash / Payment Reference (optional — verify in Finance)
                    </label>
                    <input
                      id="app-ref"
                      type="text"
                      value={paymentRef}
                      onChange={(e) => setPaymentRef(e.target.value)}
                      placeholder="e.g. MP270101.0842.H49281"
                      className="mt-1 w-full rounded-lg border border-zmc-line px-3 py-2 font-mono text-sm"
                    />
                  </div>
                )}
                {error && <p className="text-xs text-red-600">{error}</p>}
                <button
                  type="submit"
                  disabled={submitting}
                  className="flex min-h-11 w-full items-center justify-center rounded-lg bg-zmc-green px-4 py-2.5 text-sm font-semibold text-white hover:bg-zmc-green-hover disabled:opacity-60 cursor-pointer"
                >
                  {submitting ? 'Submitting...' : 'Submit Application'}
                </button>
              </form>
            )}
          </div>
        </div>
      )}

      <PaymentModal
        open={payOpen}
        category="Job application"
        amount={settings.applicationPackagePrice}
        description={`${settings.applicationPackageCount}-Application Package`}
        onClose={() => setPayOpen(false)}
      />
    </main>
  );
}
