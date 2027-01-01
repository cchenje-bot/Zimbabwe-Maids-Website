import {useMemo, useState} from 'react';
import {
  BadgeCheck,
  Briefcase,
  CheckCircle2,
  EyeOff,
  Flag,
  Plus,
  Search,
  Star,
  Wrench,
} from 'lucide-react';
import {doc, serverTimestamp, updateDoc} from 'firebase/firestore';
import {db, handleFirestoreError, OperationType} from '../../lib/firebase';
import {useAuth} from '../../context/AuthContext';
import {calculateHomeServiceFee, formatDateValue, formatMoney} from '../../lib/constants';
import {AdminServiceVerifyDrawer} from './AdminServiceVerifyDrawer';
import {AdminPostServiceModal} from './AdminPostServiceModal';
import type {
  Application,
  ApplicationStatus,
  Job,
  JobStatus,
  ReviewRecord,
  ServiceBooking,
  ServiceProvider,
} from '../../types/zmc';

const JOB_STATUSES: JobStatus[] = [
  'Pending approval',
  'Active',
  'Applications received',
  'Under recruitment',
  'Filled',
  'Expired',
  'Cancelled',
];

const APP_STATUSES: ApplicationStatus[] = [
  'Submitted',
  'Received',
  'Under review',
  'Shortlisted',
  'Interview scheduled',
  'Selected',
  'Rejected',
  'Withdrawn',
  'Successfully placed',
];

const BOOKING_STATUSES: ServiceBooking['status'][] = [
  'Quote requested',
  'Quoted',
  'Booked',
  'In progress',
  'Completed',
  'Cancelled',
];

interface JobsAppsProps {
  jobs: Job[];
  applications: Application[];
  onReload: () => Promise<void>;
}

export function AdminJobsAppsSection({jobs, applications, onReload}: JobsAppsProps) {
  const {settings} = useAuth();
  const [subView, setSubView] = useState<'jobs' | 'apps'>('jobs');
  const [search, setSearch] = useState('');
  const [jobStatusFilter, setJobStatusFilter] = useState('All');
  const [appPayFilter, setAppPayFilter] = useState('All');
  const [busyId, setBusyId] = useState('');

  const filteredJobs = useMemo(() => {
    const q = search.trim().toLowerCase();
    return jobs.filter((j) => {
      if (jobStatusFilter !== 'All' && j.status !== jobStatusFilter) return false;
      if (!q) return true;
      return (
        j.title.toLowerCase().includes(q) ||
        j.employerName.toLowerCase().includes(q) ||
        j.jobCode.toLowerCase().includes(q) ||
        j.city.toLowerCase().includes(q)
      );
    });
  }, [jobs, search, jobStatusFilter]);

  const filteredApps = useMemo(() => {
    const q = search.trim().toLowerCase();
    return applications.filter((a) => {
      if (appPayFilter !== 'All' && a.paymentStatus !== appPayFilter) return false;
      if (!q) return true;
      return (
        a.jobTitle.toLowerCase().includes(q) ||
        a.employeeName.toLowerCase().includes(q) ||
        (a.employeeCode || '').toLowerCase().includes(q)
      );
    });
  }, [applications, search, appPayFilter]);

  const updateJobStatus = async (jobId: string, status: JobStatus) => {
    setBusyId(jobId);
    try {
      await updateDoc(doc(db, 'jobs', jobId), {status, updatedAt: serverTimestamp()});
      await onReload();
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `jobs/${jobId}`);
    } finally {
      setBusyId('');
    }
  };

  const updateAppStatus = async (appId: string, status: ApplicationStatus) => {
    setBusyId(appId);
    try {
      await updateDoc(doc(db, 'applications', appId), {status, updatedAt: serverTimestamp()});
      await onReload();
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `applications/${appId}`);
    } finally {
      setBusyId('');
    }
  };

  const updateAppPayment = async (appId: string, paymentStatus: Application['paymentStatus']) => {
    setBusyId(appId);
    try {
      await updateDoc(doc(db, 'applications', appId), {
        paymentStatus,
        updatedAt: serverTimestamp(),
      });
      await onReload();
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `applications/${appId}`);
    } finally {
      setBusyId('');
    }
  };

  const pendingJobs = jobs.filter((j) => j.status === 'Pending approval').length;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl font-bold text-zmc-ink flex items-center gap-2">
            <Briefcase className="h-5 w-5 text-zmc-orange" />
            Jobs &amp; Application Moderation
          </h2>
          <p className="text-sm text-zmc-ink-muted">
            Approve vacancies and move candidate applications through the hiring pipeline.
          </p>
        </div>
        <div className="flex rounded-lg border border-zmc-line bg-zmc-canvas p-1 text-xs font-semibold">
          <button
            type="button"
            onClick={() => setSubView('jobs')}
            className={`rounded-md px-3 py-1.5 cursor-pointer ${
              subView === 'jobs' ? 'bg-zmc-surface text-zmc-ink shadow-xs' : 'text-zmc-ink-muted'
            }`}
          >
            Vacancies ({jobs.length}){pendingJobs > 0 ? ` · ${pendingJobs} pending` : ''}
          </button>
          <button
            type="button"
            onClick={() => setSubView('apps')}
            className={`rounded-md px-3 py-1.5 cursor-pointer ${
              subView === 'apps' ? 'bg-zmc-surface text-zmc-ink shadow-xs' : 'text-zmc-ink-muted'
            }`}
          >
            Applications ({applications.length})
          </button>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-zmc-ink-muted" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={
              subView === 'jobs'
                ? 'Search job code, title, employer, or city...'
                : 'Search job title, candidate, or employee ID...'
            }
            className="w-full rounded-lg border border-zmc-line bg-zmc-surface py-2 pl-9 pr-3 text-sm"
          />
        </div>
        {subView === 'jobs' ? (
          <select
            value={jobStatusFilter}
            onChange={(e) => setJobStatusFilter(e.target.value)}
            className="rounded-lg border border-zmc-line bg-zmc-surface px-3 py-2 text-sm"
          >
            <option value="All">All Statuses</option>
            {JOB_STATUSES.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        ) : (
          <select
            value={appPayFilter}
            onChange={(e) => setAppPayFilter(e.target.value)}
            className="rounded-lg border border-zmc-line bg-zmc-surface px-3 py-2 text-sm"
          >
            <option value="All">All Payment States</option>
            <option value="pending">Pending fee</option>
            <option value="paid">Paid</option>
            <option value="waived">Waived</option>
          </select>
        )}
      </div>

      {subView === 'jobs' ? (
        <div className="overflow-x-auto rounded-xl border border-zmc-line bg-zmc-surface">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-zmc-line bg-zmc-canvas text-xs text-zmc-ink-muted">
              <tr>
                <th className="px-4 py-3">Job</th>
                <th className="px-4 py-3">Employer / Location</th>
                <th className="px-4 py-3 text-right">Salary</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Quick Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zmc-line">
              {filteredJobs.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-sm text-zmc-ink-muted">
                    No job vacancies match the current filter.
                  </td>
                </tr>
              ) : (
                filteredJobs.map((j) => (
                  <tr key={j.id} className="hover:bg-zmc-canvas/50">
                    <td className="px-4 py-3">
                      <div className="font-semibold text-zmc-ink">{j.title}</div>
                      <div className="font-mono text-xs text-zmc-ink-muted">
                        {j.jobCode} · {j.category}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-xs">
                      <div className="font-medium text-zmc-ink">{j.employerName}</div>
                      <div className="text-zmc-ink-muted">
                        {j.city} – {j.suburb}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-xs tabular-nums">
                      {formatMoney(j.salaryMin, settings.currency)}
                      {j.salaryMax ? `–${formatMoney(j.salaryMax, settings.currency)}` : ''}
                    </td>
                    <td className="px-4 py-3">
                      <select
                        disabled={busyId === j.id}
                        value={j.status}
                        onChange={(ev) => void updateJobStatus(j.id, ev.target.value as JobStatus)}
                        className="rounded border border-zmc-line bg-zmc-surface px-2 py-1 text-xs"
                      >
                        {JOB_STATUSES.map((s) => (
                          <option key={s} value={s}>
                            {s}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="px-4 py-3 text-right">
                      {j.status === 'Pending approval' ? (
                        <button
                          type="button"
                          disabled={busyId === j.id}
                          onClick={() => void updateJobStatus(j.id, 'Active')}
                          className="rounded-md bg-zmc-green px-2.5 py-1 text-xs font-semibold text-white hover:bg-zmc-green-hover disabled:opacity-60 cursor-pointer"
                        >
                          Approve
                        </button>
                      ) : j.status === 'Active' ? (
                        <button
                          type="button"
                          disabled={busyId === j.id}
                          onClick={() => void updateJobStatus(j.id, 'Filled')}
                          className="rounded-md border border-zmc-line px-2.5 py-1 text-xs font-semibold text-zmc-ink hover:border-zmc-green cursor-pointer"
                        >
                          Mark Filled
                        </button>
                      ) : (
                        <span className="font-mono text-xs text-zmc-ink-muted">
                          {formatDateValue(j.createdAt)}
                        </span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-zmc-line bg-zmc-surface">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-zmc-line bg-zmc-canvas text-xs text-zmc-ink-muted">
              <tr>
                <th className="px-4 py-3">Applicant</th>
                <th className="px-4 py-3">Job Title</th>
                <th className="px-4 py-3">Fee</th>
                <th className="px-4 py-3">Payment</th>
                <th className="px-4 py-3">Pipeline Stage</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zmc-line">
              {filteredApps.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-sm text-zmc-ink-muted">
                    No applications recorded yet.
                  </td>
                </tr>
              ) : (
                filteredApps.map((a) => (
                  <tr key={a.id} className="hover:bg-zmc-canvas/50">
                    <td className="px-4 py-3">
                      <div className="font-semibold text-zmc-ink">{a.employeeName}</div>
                      <div className="font-mono text-xs text-zmc-ink-muted">
                        {a.employeeCode || '—'} · {formatDateValue(a.createdAt)}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-xs">
                      <div className="font-medium text-zmc-ink">{a.jobTitle}</div>
                      <div className="text-zmc-ink-muted line-clamp-1">{a.message}</div>
                    </td>
                    <td className="px-4 py-3 font-mono text-xs tabular-nums">
                      {formatMoney(a.feeAmount, settings.currency)}
                    </td>
                    <td className="px-4 py-3">
                      <select
                        disabled={busyId === a.id}
                        value={a.paymentStatus}
                        onChange={(ev) =>
                          void updateAppPayment(
                            a.id,
                            ev.target.value as Application['paymentStatus'],
                          )
                        }
                        className="rounded border border-zmc-line bg-zmc-surface px-2 py-1 text-xs capitalize"
                      >
                        <option value="pending">Pending</option>
                        <option value="paid">Paid</option>
                        <option value="waived">Waived</option>
                      </select>
                    </td>
                    <td className="px-4 py-3">
                      <select
                        disabled={busyId === a.id}
                        value={a.status}
                        onChange={(ev) =>
                          void updateAppStatus(a.id, ev.target.value as ApplicationStatus)
                        }
                        className="rounded border border-zmc-line bg-zmc-surface px-2 py-1 text-xs"
                      >
                        {APP_STATUSES.map((s) => (
                          <option key={s} value={s}>
                            {s}
                          </option>
                        ))}
                      </select>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

interface HomeServicesProps {
  providers: ServiceProvider[];
  bookings: ServiceBooking[];
  onReload: () => Promise<void>;
}

export function AdminHomeServicesSection({providers, bookings, onReload}: HomeServicesProps) {
  const {settings} = useAuth();
  const [busyId, setBusyId] = useState('');
  const [quoteEdits, setQuoteEdits] = useState<Record<string, string>>({});
  const [reviewProvider, setReviewProvider] = useState<ServiceProvider | null>(null);
  const [postModalOpen, setPostModalOpen] = useState(false);

  const minJobFee = Number(settings.homeServiceMinJobFee ?? 10);
  const defaultPct = Number(settings.homeServiceCommissionPercent ?? 15);

  const totalCommission = useMemo(
    () =>
      bookings
        .filter((b) => b.status === 'Booked' || b.status === 'In progress' || b.status === 'Completed')
        .reduce((sum, b) => {
          const price = Number(b.quotedPrice || 0);
          const pct = Number(b.commissionPercent ?? defaultPct);
          const minF = Number(b.minFeeAmount ?? minJobFee);
          return sum + calculateHomeServiceFee(price, pct, minF);
        }, 0),
    [bookings, defaultPct, minJobFee],
  );

  const updateBooking = async (
    b: ServiceBooking,
    patch: Partial<
      Pick<ServiceBooking, 'status' | 'quotedPrice' | 'commissionPercent' | 'minFeeAmount' | 'commissionAmount'>
    >,
  ) => {
    setBusyId(b.id);
    try {
      await updateDoc(doc(db, 'serviceBookings', b.id), {
        ...patch,
        updatedAt: serverTimestamp(),
      });
      await onReload();
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `serviceBookings/${b.id}`);
    } finally {
      setBusyId('');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl font-bold text-zmc-ink flex items-center gap-2">
            <Wrench className="h-5 w-5 text-zmc-orange" />
            ZMC Home Services Management
          </h2>
          <p className="text-sm text-zmc-ink-muted">
            Review ID, Police Clearance, Company Profile, Certificate of Incorporation &amp;
            Portfolio. Fee: min {formatMoney(minJobFee, settings.currency)}/job &amp; {defaultPct}%
            of invoice.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => setPostModalOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-zmc-orange px-3.5 py-2 text-xs font-semibold text-white hover:bg-zmc-orange-hover cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
            Post Supplier Profile
          </button>
          <div className="rounded-xl border border-zmc-line bg-zmc-surface px-4 py-2 text-right">
            <div className="text-[11px] text-zmc-ink-muted">Fees Owed (Active/Done)</div>
            <div className="font-mono text-lg font-bold text-zmc-green tabular-nums">
              {formatMoney(totalCommission, settings.currency)}
            </div>
          </div>
        </div>
      </div>

      {/* Service Providers */}
      <div className="overflow-x-auto rounded-xl border border-zmc-line bg-zmc-surface">
        <div className="border-b border-zmc-line px-5 py-3 font-display text-base font-bold text-zmc-ink">
          Registered Suppliers ({providers.length})
        </div>
        <table className="w-full text-left text-sm">
          <thead className="border-b border-zmc-line bg-zmc-canvas text-xs text-zmc-ink-muted">
            <tr>
              <th className="px-4 py-3">Supplier</th>
              <th className="px-4 py-3">Type / Category</th>
              <th className="px-4 py-3">Docs Submitted</th>
              <th className="px-4 py-3 text-right">Base Rate</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3 text-right">Review</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zmc-line">
            {providers.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-4 py-6 text-center text-sm text-zmc-ink-muted">
                  No home service providers registered yet.
                </td>
              </tr>
            ) : (
              providers.map((p) => {
                const isCompany = p.supplierType === 'Company';
                const totalDocs = isCompany ? 5 : 3;
                const submittedCount = [
                  p.idSubmitted,
                  p.policeClearanceSubmitted,
                  ...(isCompany ? [p.companyProfileSubmitted, p.certificateOfIncSubmitted] : []),
                  p.portfolioSubmitted,
                ].filter(Boolean).length;
                return (
                  <tr key={p.id}>
                    <td className="px-4 py-3">
                      <div className="font-semibold text-zmc-ink flex items-center gap-1.5">
                        {p.businessName}
                        {p.verified && <BadgeCheck className="h-4 w-4 text-zmc-green" />}
                      </div>
                      <div className="font-mono text-xs text-zmc-ink-muted">{p.providerCode}</div>
                    </td>
                    <td className="px-4 py-3 text-xs">
                      <div className="font-medium text-zmc-ink">
                        {isCompany ? 'Company' : 'Individual'} · {p.category}
                      </div>
                      <div className="text-zmc-ink-muted">
                        {p.city} – {p.suburb}
                      </div>
                    </td>
                    <td className="px-4 py-3 font-mono text-xs tabular-nums">
                      {submittedCount}/{totalDocs} docs
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-xs tabular-nums">
                      {formatMoney(p.basePrice, settings.currency)} / {p.unit}
                    </td>
                    <td className="px-4 py-3 text-xs font-semibold">
                      <span className={p.verified ? 'text-zmc-green' : 'text-zmc-orange'}>
                        {p.verificationStatus || (p.verified ? 'Verified & Traceable' : 'Pending Review')}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => setReviewProvider(p)}
                        className={`rounded-md px-2.5 py-1 text-xs font-semibold cursor-pointer ${
                          p.verified
                            ? 'border border-zmc-line text-zmc-ink-secondary hover:bg-zmc-canvas'
                            : 'bg-zmc-green text-white hover:bg-zmc-green-hover'
                        }`}
                      >
                        {p.verified ? 'Inspect Docs' : 'Review & Verify'}
                      </button>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Bookings & Quotes */}
      <div className="overflow-x-auto rounded-xl border border-zmc-line bg-zmc-surface">
        <div className="border-b border-zmc-line px-5 py-3 font-display text-base font-bold text-zmc-ink">
          Quote Requests &amp; Bookings ({bookings.length})
        </div>
        <table className="w-full text-left text-sm">
          <thead className="border-b border-zmc-line bg-zmc-canvas text-xs text-zmc-ink-muted">
            <tr>
              <th className="px-4 py-3">Booking</th>
              <th className="px-4 py-3">Customer / Provider</th>
              <th className="px-4 py-3">Quoted Price ($)</th>
              <th className="px-4 py-3 text-right">ZMC Comm.</th>
              <th className="px-4 py-3">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zmc-line">
            {bookings.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-4 py-6 text-center text-sm text-zmc-ink-muted">
                  No home service bookings or quote requests yet.
                </td>
              </tr>
            ) : (
              bookings.map((b) => {
                const pct = Number(b.commissionPercent ?? defaultPct);
                const minF = Number(b.minFeeAmount ?? minJobFee);
                const price = Number(b.quotedPrice || 0);
                const commission = calculateHomeServiceFee(price, pct, minF);
                const minApplied = (price * pct) / 100 < minF;
                const editVal = quoteEdits[b.id] ?? (b.quotedPrice ? String(b.quotedPrice) : '');
                return (
                  <tr key={b.id}>
                    <td className="px-4 py-3">
                      <div className="font-mono text-xs font-semibold">{b.bookingCode}</div>
                      <div className="text-xs text-zmc-ink-muted">
                        {b.serviceCategory} · {b.preferredDate}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-xs">
                      <div className="font-medium text-zmc-ink">
                        {b.customerName} ({b.location})
                      </div>
                      <div className="text-zmc-ink-muted">Provider: {b.providerName}</div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-1.5">
                        <input
                          type="number"
                          min={0}
                          value={editVal}
                          onChange={(e) =>
                            setQuoteEdits((prev) => ({...prev, [b.id]: e.target.value}))
                          }
                          placeholder="0"
                          className="w-20 rounded border border-zmc-line px-2 py-1 font-mono text-xs tabular-nums"
                        />
                        <button
                          type="button"
                          disabled={busyId === b.id}
                          onClick={() => {
                            const nextPrice = Number(editVal || 0);
                            void updateBooking(b, {
                              quotedPrice: nextPrice,
                              commissionPercent: pct,
                              minFeeAmount: minF,
                              commissionAmount: calculateHomeServiceFee(nextPrice, pct, minF),
                              status: b.status === 'Quote requested' ? 'Quoted' : b.status,
                            });
                          }}
                          className="rounded border border-zmc-line px-2 py-1 text-[11px] font-semibold hover:border-zmc-orange cursor-pointer"
                        >
                          Save
                        </button>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-xs font-semibold text-zmc-green tabular-nums">
                      <div>{formatMoney(commission, settings.currency)}</div>
                      <div className="text-[10px] font-normal text-zmc-ink-muted">
                        {minApplied ? `min ${formatMoney(minF)}` : `${pct}%`}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <select
                        disabled={busyId === b.id}
                        value={b.status}
                        onChange={(ev) =>
                          void updateBooking(b, {
                            status: ev.target.value as ServiceBooking['status'],
                          })
                        }
                        className="rounded border border-zmc-line bg-zmc-surface px-2 py-1 text-xs"
                      >
                        {BOOKING_STATUSES.map((s) => (
                          <option key={s} value={s}>
                            {s}
                          </option>
                        ))}
                      </select>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      <AdminServiceVerifyDrawer
        provider={reviewProvider}
        onClose={() => setReviewProvider(null)}
        onUpdated={onReload}
      />
      <AdminPostServiceModal
        open={postModalOpen}
        onClose={() => setPostModalOpen(false)}
        onSaved={onReload}
      />
    </div>
  );
}

interface ReviewsProps {
  reviews: ReviewRecord[];
  onReload: () => Promise<void>;
}

export function AdminReviewsSection({reviews, onReload}: ReviewsProps) {
  const [filter, setFilter] = useState<'all' | ReviewRecord['status']>('all');
  const [busyId, setBusyId] = useState('');

  const visible = useMemo(
    () => (filter === 'all' ? reviews : reviews.filter((r) => r.status === filter)),
    [reviews, filter],
  );

  const setReviewStatus = async (id: string, status: ReviewRecord['status']) => {
    setBusyId(id);
    try {
      await updateDoc(doc(db, 'reviews', id), {status});
      await onReload();
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `reviews/${id}`);
    } finally {
      setBusyId('');
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl font-bold text-zmc-ink flex items-center gap-2">
            <Star className="h-5 w-5 text-zmc-orange" />
            Reviews &amp; Dispute Moderation
          </h2>
          <p className="text-sm text-zmc-ink-muted">
            Publish verified reviews, flag disputes, or hide abusive feedback from public pages.
          </p>
        </div>
        <select
          value={filter}
          onChange={(e) => setFilter(e.target.value as typeof filter)}
          className="rounded-lg border border-zmc-line bg-zmc-surface px-3 py-2 text-sm"
        >
          <option value="all">All Reviews ({reviews.length})</option>
          <option value="published">Published</option>
          <option value="flagged">Flagged</option>
          <option value="hidden">Hidden</option>
        </select>
      </div>

      <div className="rounded-xl border border-zmc-line bg-zmc-surface divide-y divide-zmc-line">
        {visible.length === 0 ? (
          <div className="p-8 text-center text-sm text-zmc-ink-muted">
            No reviews found for this filter.
          </div>
        ) : (
          visible.map((r) => (
            <div key={r.id} className="flex flex-wrap items-start justify-between gap-4 p-4">
              <div className="space-y-1 max-w-2xl">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="font-mono font-bold text-zmc-orange tabular-nums">
                    {r.overallRating.toFixed(1)}/5
                  </span>
                  <span className="font-semibold text-zmc-ink">{r.reviewerName}</span>
                  <span className="text-zmc-ink-muted">reviewed</span>
                  <span className="font-semibold text-zmc-ink">{r.targetName}</span>
                  <span className="text-zmc-ink-muted capitalize">
                    ({r.targetType.replace('_', ' ')})
                  </span>
                  <span
                    className={`rounded px-1.5 py-0.5 text-[11px] font-semibold capitalize ${
                      r.status === 'published'
                        ? 'bg-emerald-50 text-zmc-green'
                        : r.status === 'flagged'
                          ? 'bg-orange-50 text-zmc-orange'
                          : 'bg-gray-100 text-zmc-ink-muted'
                    }`}
                  >
                    {r.status}
                  </span>
                </div>
                <p className="text-sm text-zmc-ink-secondary">“{r.comment}”</p>
                <div className="font-mono text-[11px] text-zmc-ink-muted">
                  {formatDateValue(r.createdAt)}
                </div>
              </div>
              <div className="flex items-center gap-2">
                {r.status !== 'published' && (
                  <button
                    type="button"
                    disabled={busyId === r.id}
                    onClick={() => void setReviewStatus(r.id, 'published')}
                    className="inline-flex items-center gap-1 rounded-md bg-zmc-green px-2.5 py-1.5 text-xs font-semibold text-white cursor-pointer"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Publish
                  </button>
                )}
                {r.status !== 'flagged' && (
                  <button
                    type="button"
                    disabled={busyId === r.id}
                    onClick={() => void setReviewStatus(r.id, 'flagged')}
                    className="inline-flex items-center gap-1 rounded-md border border-zmc-orange px-2.5 py-1.5 text-xs font-semibold text-zmc-orange cursor-pointer"
                  >
                    <Flag className="h-3.5 w-3.5" />
                    Flag
                  </button>
                )}
                {r.status !== 'hidden' && (
                  <button
                    type="button"
                    disabled={busyId === r.id}
                    onClick={() => void setReviewStatus(r.id, 'hidden')}
                    className="inline-flex items-center gap-1 rounded-md border border-zmc-line px-2.5 py-1.5 text-xs font-semibold text-zmc-ink-secondary hover:bg-zmc-canvas cursor-pointer"
                  >
                    <EyeOff className="h-3.5 w-3.5" />
                    Hide
                  </button>
                )}
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
