import {useEffect, useState, type FormEvent} from 'react';
import {CheckCircle2, Lock, Sparkles, Star} from 'lucide-react';
import {
  addDoc,
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import {db, formatCode, handleFirestoreError, OperationType} from '../../lib/firebase';
import {useAuth} from '../../context/AuthContext';
import {
  ACCOMMODATION_TYPES,
  AVAILABILITY_STATUSES,
  calculateHomeServiceFee,
  formatDateValue,
  formatMoney,
  HOME_SERVICE_CATEGORIES,
  JOB_CATEGORIES,
  ZIMBABWE_CITIES,
} from '../../lib/constants';
import {compressVerificationImage} from '../../lib/imageUtils';
import {PaymentModal} from '../../components/PaymentModal';
import {WhatsAppHelpDeskWidget} from '../../components/WhatsAppChatWidget';
import type {
  Application,
  ApplicationStatus,
  AvailabilityStatus,
  EmployeePublic,
  Job,
  ServiceBooking,
  ServiceProvider,
  ServiceProviderContactPrivate,
  ServiceProviderDocsPrivate,
  ServiceSupplierType,
  TransactionRecord,
} from '../../types/zmc';

export function UserDashboardPanels({
  onGoToPage,
}: {
  onGoToPage: (route: 'workers' | 'jobs' | 'post-job' | 'services') => void;
}) {
  const {
    firebaseUser,
    profile,
    settings,
    hasActiveEmployerSub,
    hasActiveEmployeeFeatured,
  } = useAuth();
  const [payState, setPayState] = useState<{
    open: boolean;
    category: 'Employer subscription' | 'Employee subscription';
    amount: number;
    description: string;
  }>({
    open: false,
    category: 'Employer subscription',
    amount: settings.employerSubPrice,
    description: '',
  });

  if (!firebaseUser || !profile) return null;

  return (
    <div className="space-y-8">
      {/* Account Summary Strip */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-zmc-line bg-zmc-surface p-5">
        <div>
          <p className="font-mono text-xs text-zmc-ink-muted">
            {profile.accountCode || 'ZMC-USER'} · {profile.role.replace('_', ' ')}
          </p>
          <h1 className="font-display text-2xl font-bold text-zmc-ink">{profile.displayName}</h1>
          <p className="text-sm text-zmc-ink-muted">
            {profile.city || 'Zimbabwe'}
            {profile.suburb ? ` – ${profile.suburb}` : ''} · {profile.email}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {profile.role === 'employer' && (
            <button
              type="button"
              onClick={() =>
                setPayState({
                  open: true,
                  category: 'Employer subscription',
                  amount: settings.employerSubPrice,
                  description: `Profile Viewing Fee (${formatMoney(settings.employerSubPrice, settings.currency)} — deducted from ${settings.placementFeePercent}% placement fee)`,
                })
              }
              className="inline-flex items-center gap-2 rounded-lg bg-zmc-orange px-4 py-2 text-sm font-semibold text-white hover:bg-zmc-orange-hover cursor-pointer"
            >
              <Lock className="h-4 w-4" />
              {hasActiveEmployerSub
                ? `Active Access (exp ${formatDateValue(profile.employerSubExpiresAt)})`
                : `Pay ${formatMoney(settings.employerSubPrice, settings.currency)} View Fee (Deducted from ${settings.placementFeePercent}%)`}
            </button>
          )}
          {profile.role === 'employee' && (
            <button
              type="button"
              onClick={() =>
                setPayState({
                  open: true,
                  category: 'Employee subscription',
                  amount: settings.employeeSubPrice,
                  description: 'Employee Admin Fee (Non-Refundable)',
                })
              }
              className="inline-flex items-center gap-2 rounded-lg bg-zmc-orange px-4 py-2 text-sm font-semibold text-white hover:bg-zmc-orange-hover cursor-pointer"
            >
              <Sparkles className="h-4 w-4" />
              {hasActiveEmployeeFeatured
                ? `Admin Fee Paid (Active)`
                : `Pay ${formatMoney(settings.employeeSubPrice, settings.currency)} Admin Fee (Non-Refundable)`}
            </button>
          )}
        </div>
      </div>

      {profile.role === 'employee' && <EmployeeSelfPanel onBrowseJobs={() => onGoToPage('jobs')} />}
      {profile.role === 'employer' && (
        <EmployerSelfPanel
          onPostJob={() => onGoToPage('post-job')}
          onBrowseWorkers={() => onGoToPage('workers')}
        />
      )}
      {profile.role === 'service_provider' && <ProviderSelfPanel />}

      <WhatsAppHelpDeskWidget
        compact
        note="Need instant help with your account, profile verification, fees, or a placement? Chat directly with our support desk on either official WhatsApp number."
      />

      <UserTransactionsPanel uid={firebaseUser.uid} />

      <PaymentModal
        open={payState.open}
        category={payState.category}
        amount={payState.amount}
        description={payState.description}
        onClose={() => setPayState((s) => ({...s, open: false}))}
      />
    </div>
  );
}

function EmployeeSelfPanel({onBrowseJobs}: {onBrowseJobs: () => void}) {
  const {firebaseUser, profile} = useAuth();
  const [myApps, setMyApps] = useState<Application[]>([]);
  const [displayName, setDisplayName] = useState(profile?.displayName || '');
  const [age, setAge] = useState(26);
  const [category, setCategory] = useState('Maids');
  const [experienceYears, setExperienceYears] = useState(3);
  const [preferredSalaryMin, setPreferredSalaryMin] = useState(150);
  const [preferredSalaryMax, setPreferredSalaryMax] = useState(200);
  const [accommodation, setAccommodation] = useState('Stay-in / Live-in');
  const [availabilityStatus, setAvailabilityStatus] =
    useState<AvailabilityStatus>('Available immediately');
  const [skills, setSkills] = useState('');
  const [languages, setLanguages] = useState('English, Shona');
  const [bio, setBio] = useState('');
  const [phone, setPhone] = useState(profile?.phone || '');
  const [whatsapp, setWhatsapp] = useState(profile?.phone || '');
  const [address, setAddress] = useState('');
  const [nationalIdMasked, setNationalIdMasked] = useState('');
  const [referencesText, setReferencesText] = useState('');
  const [documentsSummary, setDocumentsSummary] = useState('');
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState('');

  useEffect(() => {
    if (!firebaseUser) return;
    async function load() {
      const uid = firebaseUser!.uid;
      try {
        const [empSnap, appSnap] = await Promise.all([
          getDocs(query(collection(db, 'employees'), where('ownerUid', '==', uid), limit(1))),
          getDocs(query(collection(db, 'applications'), where('employeeUid', '==', uid), limit(50))),
        ]);
        if (!empSnap.empty) {
          const d = empSnap.docs[0].data() as EmployeePublic;
          setDisplayName(d.displayName);
          setAge(d.age);
          setCategory(d.category);
          setExperienceYears(d.experienceYears);
          setPreferredSalaryMin(d.preferredSalaryMin || 150);
          setPreferredSalaryMax(d.preferredSalaryMax || 200);
          setAccommodation(d.accommodation || 'Stay-in / Live-in');
          setAvailabilityStatus(d.availabilityStatus);
          setSkills(d.skills || '');
          setLanguages(d.languages || '');
          setBio(d.bio || '');
        }
        setMyApps(appSnap.docs.map((x) => ({id: x.id, ...x.data()}) as Application));
      } catch {
        // Ignore empty state
      }
    }
    void load();
  }, [firebaseUser]);

  const handleSaveProfile = async (e: FormEvent) => {
    e.preventDefault();
    if (!firebaseUser || !profile) return;
    setSaving(true);
    setSavedMsg('');
    const empDocId = firebaseUser.uid;
    const empCode = profile.accountCode || formatCode('ZMC-EMP');
    try {
      await setDoc(
        doc(db, 'employees', empDocId),
        {
          ownerUid: firebaseUser.uid,
          employeeCode: empCode,
          displayName: displayName.trim().slice(0, 80),
          age: Number(age) || 25,
          city: profile.city || 'Harare',
          suburb: profile.suburb || 'CBD',
          category,
          experienceYears: Number(experienceYears) || 0,
          preferredSalaryMin: Number(preferredSalaryMin) || 0,
          preferredSalaryMax: Number(preferredSalaryMax) || 0,
          arrangement: 'Full-time',
          accommodation,
          availabilityStatus,
          skills: skills.slice(0, 400),
          languages: languages.slice(0, 200),
          bio: bio.slice(0, 800),
          verificationStatus: 'Unverified',
          isFeatured: false,
          ratingAvg: 0,
          reviewCount: 0,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        },
        {merge: true},
      );

      await setDoc(doc(db, 'employeeContacts', empDocId), {
        ownerUid: firebaseUser.uid,
        employeeCode: empCode,
        fullName: displayName.trim().slice(0, 120),
        phone: (phone || profile.phone || '').slice(0, 40),
        whatsapp: (whatsapp || phone || profile.phone || '').slice(0, 40),
        residentialAddress: address.slice(0, 240),
        nationalIdMasked: nationalIdMasked.slice(0, 40),
        referencesText: referencesText.slice(0, 500),
        documentsSummary: documentsSummary.slice(0, 600),
        updatedAt: serverTimestamp(),
      });
      setSavedMsg('Public profile and isolated private contacts saved.');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `employees/${empDocId}`);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      <form
        onSubmit={handleSaveProfile}
        className="space-y-4 rounded-xl border border-zmc-line bg-zmc-surface p-6 lg:col-span-7"
      >
        <div className="flex items-center justify-between">
          <h2 className="font-display text-xl font-bold text-zmc-ink">
            My Domestic Worker Profile
          </h2>
          {savedMsg && (
            <span className="inline-flex items-center gap-1 text-xs font-medium text-zmc-green">
              <CheckCircle2 className="h-3.5 w-3.5" />
              Saved
            </span>
          )}
        </div>
        <p className="text-xs text-zmc-ink-muted">
          Phone numbers, WhatsApp, address, IDs, and references are saved separately in protected
          storage — never exposed publicly.
        </p>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label className="block text-xs font-medium text-zmc-ink-secondary">
              Approved Display Name
            </label>
            <input
              required
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className="mt-1 w-full rounded-lg border border-zmc-line px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-zmc-ink-secondary">Category</label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="mt-1 w-full rounded-lg border border-zmc-line bg-zmc-surface px-3 py-2 text-sm"
            >
              {JOB_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-zmc-ink-secondary">Age</label>
            <input
              type="number"
              min={18}
              max={80}
              value={age}
              onChange={(e) => setAge(Number(e.target.value))}
              className="mt-1 w-full rounded-lg border border-zmc-line px-3 py-2 font-mono text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-zmc-ink-secondary">
              Years Experience
            </label>
            <input
              type="number"
              min={0}
              max={60}
              value={experienceYears}
              onChange={(e) => setExperienceYears(Number(e.target.value))}
              className="mt-1 w-full rounded-lg border border-zmc-line px-3 py-2 font-mono text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-zmc-ink-secondary">
              Availability Status
            </label>
            <select
              value={availabilityStatus}
              onChange={(e) => setAvailabilityStatus(e.target.value as AvailabilityStatus)}
              className="mt-1 w-full rounded-lg border border-zmc-line bg-zmc-surface px-3 py-2 text-sm"
            >
              {AVAILABILITY_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-zmc-ink-secondary">
              Accommodation
            </label>
            <select
              value={accommodation}
              onChange={(e) => setAccommodation(e.target.value)}
              className="mt-1 w-full rounded-lg border border-zmc-line bg-zmc-surface px-3 py-2 text-sm"
            >
              {ACCOMMODATION_TYPES.map((a) => (
                <option key={a} value={a}>
                  {a}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-zmc-ink-secondary">
              Preferred Salary Min (USD)
            </label>
            <input
              type="number"
              value={preferredSalaryMin}
              onChange={(e) => setPreferredSalaryMin(Number(e.target.value))}
              className="mt-1 w-full rounded-lg border border-zmc-line px-3 py-2 font-mono text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-zmc-ink-secondary">
              Preferred Salary Max (USD)
            </label>
            <input
              type="number"
              value={preferredSalaryMax}
              onChange={(e) => setPreferredSalaryMax(Number(e.target.value))}
              className="mt-1 w-full rounded-lg border border-zmc-line px-3 py-2 font-mono text-sm"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-zmc-ink-secondary">
              Skills &amp; Languages
            </label>
            <input
              value={skills}
              onChange={(e) => setSkills(e.target.value)}
              placeholder="Cooking, deep cleaning, infant care, driving..."
              className="mt-1 w-full rounded-lg border border-zmc-line px-3 py-2 text-sm"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-zmc-ink-secondary">Short Bio</label>
            <textarea
              rows={2}
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              className="mt-1 w-full rounded-lg border border-zmc-line p-2.5 text-sm"
            />
          </div>
        </div>

        <div className="border-t border-zmc-line pt-4">
          <h3 className="text-sm font-semibold text-zmc-ink mb-3 flex items-center gap-1.5">
            <Lock className="h-3.5 w-3.5 text-zmc-orange" />
            Protected Contact &amp; Document Info (Private)
          </h3>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <input
              required
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="Phone number (+263...)"
              className="rounded-lg border border-zmc-line px-3 py-2 text-sm"
            />
            <input
              required
              value={whatsapp}
              onChange={(e) => setWhatsapp(e.target.value)}
              placeholder="WhatsApp number (+263...)"
              className="rounded-lg border border-zmc-line px-3 py-2 text-sm"
            />
            <input
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="Residential address (private)"
              className="rounded-lg border border-zmc-line px-3 py-2 text-sm"
            />
            <input
              value={nationalIdMasked}
              onChange={(e) => setNationalIdMasked(e.target.value)}
              placeholder="National ID ref (e.g. 63-***-A-**)"
              className="rounded-lg border border-zmc-line px-3 py-2 text-sm"
            />
            <input
              value={referencesText}
              onChange={(e) => setReferencesText(e.target.value)}
              placeholder="Previous employer & reference contacts"
              className="sm:col-span-2 rounded-lg border border-zmc-line px-3 py-2 text-sm"
            />
            <input
              value={documentsSummary}
              onChange={(e) => setDocumentsSummary(e.target.value)}
              placeholder="Documents ready (ID, Police Clearance, CV, Certificates)"
              className="sm:col-span-2 rounded-lg border border-zmc-line px-3 py-2 text-sm"
            />
          </div>
        </div>

        <button
          type="submit"
          disabled={saving}
          className="rounded-lg bg-zmc-green px-5 py-2.5 text-sm font-semibold text-white hover:bg-zmc-green-hover disabled:opacity-60 cursor-pointer"
        >
          {saving ? 'Saving...' : 'Save Profile'}
        </button>
      </form>

      <div className="rounded-xl border border-zmc-line bg-zmc-surface p-6 lg:col-span-5">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-display text-xl font-bold text-zmc-ink">My Job Applications</h2>
          <button
            type="button"
            onClick={onBrowseJobs}
            className="text-xs font-semibold text-zmc-orange hover:underline cursor-pointer"
          >
            Find Jobs →
          </button>
        </div>
        {myApps.length === 0 ? (
          <p className="mt-4 text-sm text-zmc-ink-muted">You have not applied to any jobs yet.</p>
        ) : (
          <div className="mt-4 divide-y divide-zmc-line">
            {myApps.map((app) => (
              <div key={app.id} className="py-3 text-sm">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-zmc-ink">{app.jobTitle}</span>
                  <span className="text-xs font-semibold text-zmc-green">{app.status}</span>
                </div>
                <p className="mt-0.5 text-xs text-zmc-ink-muted">
                  Fee: {formatMoney(app.feeAmount)} ({app.paymentStatus})
                </p>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function EmployerSelfPanel({
  onPostJob,
  onBrowseWorkers,
}: {
  onPostJob: () => void;
  onBrowseWorkers: () => void;
}) {
  const {firebaseUser, profile} = useAuth();
  const [myJobs, setMyJobs] = useState<Job[]>([]);
  const [apps, setApps] = useState<Application[]>([]);
  const [reviewTarget, setReviewTarget] = useState('');
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewComment, setReviewComment] = useState('');
  const [reviewDone, setReviewDone] = useState('');

  useEffect(() => {
    if (!firebaseUser) return;
    const uid = firebaseUser.uid;
    Promise.all([
      getDocs(query(collection(db, 'jobs'), where('ownerUid', '==', uid), limit(50))),
      getDocs(query(collection(db, 'applications'), where('employerUid', '==', uid), limit(50))),
    ])
      .then(([jobSnap, appSnap]) => {
        setMyJobs(jobSnap.docs.map((d) => ({id: d.id, ...d.data()}) as Job));
        setApps(appSnap.docs.map((d) => ({id: d.id, ...d.data()}) as Application));
      })
      .catch(() => {});
  }, [firebaseUser]);

  const handleStatusChange = async (appId: string, nextStatus: ApplicationStatus) => {
    try {
      await updateDoc(doc(db, 'applications', appId), {
        status: nextStatus,
        updatedAt: serverTimestamp(),
      });
      setApps((prev) => prev.map((a) => (a.id === appId ? {...a, status: nextStatus} : a)));
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `applications/${appId}`);
    }
  };

  const handleSubmitReview = async (e: FormEvent) => {
    e.preventDefault();
    if (!firebaseUser || !profile || !reviewTarget.trim() || !reviewComment.trim()) return;
    try {
      await addDoc(collection(db, 'reviews'), {
        targetType: 'employee',
        targetId: reviewTarget.trim().replace(/\s+/g, '-').toLowerCase(),
        targetName: reviewTarget.trim().slice(0, 120),
        reviewerUid: firebaseUser.uid,
        reviewerName: profile.displayName,
        overallRating: Number(reviewRating),
        comment: reviewComment.trim().slice(0, 600),
        status: 'published',
        createdAt: serverTimestamp(),
      });
      setReviewDone('Review submitted and published.');
      setReviewTarget('');
      setReviewComment('');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'reviews');
    }
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-xl border border-zmc-line bg-zmc-surface p-6">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display text-xl font-bold text-zmc-ink">My Posted Vacancies</h2>
            <button
              type="button"
              onClick={onPostJob}
              className="rounded-lg bg-zmc-orange px-3 py-1.5 text-xs font-semibold text-white cursor-pointer"
            >
              + Post Job
            </button>
          </div>
          {myJobs.length === 0 ? (
            <p className="mt-4 text-sm text-zmc-ink-muted">No vacancies posted yet.</p>
          ) : (
            <div className="mt-4 divide-y divide-zmc-line">
              {myJobs.map((j) => (
                <div key={j.id} className="flex items-center justify-between py-3 text-sm">
                  <div>
                    <div className="font-semibold text-zmc-ink">{j.title}</div>
                    <div className="text-xs text-zmc-ink-muted">
                      {j.city} – {j.suburb} · {formatMoney(j.salaryMin)}
                    </div>
                  </div>
                  <span className="text-xs font-medium text-zmc-green">{j.status}</span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-xl border border-zmc-line bg-zmc-surface p-6">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display text-xl font-bold text-zmc-ink">
              Received Applications ({apps.length})
            </h2>
            <button
              type="button"
              onClick={onBrowseWorkers}
              className="text-xs font-semibold text-zmc-orange hover:underline cursor-pointer"
            >
              Browse Workers →
            </button>
          </div>
          {apps.length === 0 ? (
            <p className="mt-4 text-sm text-zmc-ink-muted">No applications received yet.</p>
          ) : (
            <div className="mt-4 divide-y divide-zmc-line">
              {apps.map((app) => (
                <div key={app.id} className="py-3 text-sm space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-zmc-ink">{app.employeeName}</span>
                    <select
                      value={app.status}
                      onChange={(e) =>
                        void handleStatusChange(app.id, e.target.value as ApplicationStatus)
                      }
                      className="rounded border border-zmc-line bg-zmc-surface px-2 py-1 text-xs"
                    >
                      {[
                        'Submitted',
                        'Under review',
                        'Shortlisted',
                        'Interview scheduled',
                        'Selected',
                        'Rejected',
                      ].map((s) => (
                        <option key={s} value={s}>
                          {s}
                        </option>
                      ))}
                    </select>
                  </div>
                  <p className="text-xs text-zmc-ink-muted">{app.jobTitle}</p>
                  <p className="text-xs text-zmc-ink-secondary">{app.message}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      <form
        onSubmit={handleSubmitReview}
        className="rounded-xl border border-zmc-line bg-zmc-surface p-6 space-y-3"
      >
        <h2 className="font-display text-lg font-bold text-zmc-ink flex items-center gap-2">
          <Star className="h-4 w-4 text-zmc-orange" />
          Rate a Placed Employee
        </h2>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <input
            required
            value={reviewTarget}
            onChange={(e) => setReviewTarget(e.target.value)}
            placeholder="Employee name (e.g. Jane M.)"
            className="rounded-lg border border-zmc-line px-3 py-2 text-sm"
          />
          <select
            value={reviewRating}
            onChange={(e) => setReviewRating(Number(e.target.value))}
            className="rounded-lg border border-zmc-line bg-zmc-surface px-3 py-2 text-sm"
          >
            {[5, 4, 3, 2, 1].map((n) => (
              <option key={n} value={n}>
                {n} Stars
              </option>
            ))}
          </select>
          <button
            type="submit"
            className="rounded-lg bg-zmc-green px-4 py-2 text-sm font-semibold text-white hover:bg-zmc-green-hover cursor-pointer"
          >
            Submit Rating
          </button>
        </div>
        <textarea
          required
          rows={2}
          value={reviewComment}
          onChange={(e) => setReviewComment(e.target.value)}
          placeholder="Share feedback on reliability, cleanliness, punctuality, and professionalism..."
          className="w-full rounded-lg border border-zmc-line p-2.5 text-sm"
        />
        {reviewDone && <p className="text-xs font-medium text-zmc-green">{reviewDone}</p>}
      </form>
    </div>
  );
}

function ProviderSelfPanel() {
  const {firebaseUser, profile, settings} = useAuth();
  const [bookings, setBookings] = useState<ServiceBooking[]>([]);
  const [existingId, setExistingId] = useState<string | null>(null);
  const [existingCode, setExistingCode] = useState<string>('');
  const [currentVerified, setCurrentVerified] = useState(false);
  const [currentStatus, setCurrentStatus] = useState<string>('Pending Verification');
  const [adminNotes, setAdminNotes] = useState('');

  const [supplierType, setSupplierType] = useState<ServiceSupplierType>('Individual');
  const [businessName, setBusinessName] = useState(profile?.displayName || '');
  const [category, setCategory] = useState('Deep cleaning');
  const [city, setCity] = useState(profile?.city || 'Harare');
  const [suburb, setSuburb] = useState(profile?.suburb || 'CBD');
  const [basePrice, setBasePrice] = useState(40);
  const [unit, setUnit] = useState('per visit');
  const [description, setDescription] = useState('');

  // Traceable private contact
  const [contactName, setContactName] = useState(profile?.displayName || '');
  const [phone, setPhone] = useState(profile?.phone || '');
  const [whatsapp, setWhatsapp] = useState(profile?.phone || '');
  const [email, setEmail] = useState(profile?.email || '');
  const [physicalAddress, setPhysicalAddress] = useState('');

  // Confidential verification documents
  const [nationalIdNumber, setNationalIdNumber] = useState('');
  const [idDocUrl, setIdDocUrl] = useState('');
  const [policeClearanceRef, setPoliceClearanceRef] = useState('');
  const [policeDocUrl, setPoliceDocUrl] = useState('');
  const [companyProfileSummary, setCompanyProfileSummary] = useState('');
  const [companyProfileUrl, setCompanyProfileUrl] = useState('');
  const [certificateOfIncRef, setCertificateOfIncRef] = useState('');
  const [certificateOfIncUrl, setCertificateOfIncUrl] = useState('');
  const [portfolioSummary, setPortfolioSummary] = useState('');
  const [portfolioUrl, setPortfolioUrl] = useState('');
  const [portfolioDocUrl, setPortfolioDocUrl] = useState('');

  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState('');
  const [error, setError] = useState('');

  const minJobFee = Number(settings.homeServiceMinJobFee ?? 10);
  const commPct = Number(settings.homeServiceCommissionPercent ?? 15);

  useEffect(() => {
    if (!firebaseUser) return;
    const uid = firebaseUser.uid;
    Promise.all([
      getDocs(query(collection(db, 'serviceProviders'), where('ownerUid', '==', uid), limit(1))),
      getDocs(query(collection(db, 'serviceBookings'), where('providerOwnerUid', '==', uid), limit(50))),
    ])
      .then(async ([provSnap, bookSnap]) => {
        if (!provSnap.empty) {
          const provDoc = provSnap.docs[0];
          const d = provDoc.data() as ServiceProvider;
          setExistingId(provDoc.id);
          setExistingCode(d.providerCode);
          setCurrentVerified(Boolean(d.verified));
          setCurrentStatus(d.verificationStatus || (d.verified ? 'Verified & Traceable' : 'Pending Verification'));
          setSupplierType(d.supplierType || 'Individual');
          setBusinessName(d.businessName);
          setCategory(d.category);
          setCity(d.city || 'Harare');
          setSuburb(d.suburb || 'CBD');
          setBasePrice(d.basePrice);
          setUnit(d.unit);
          setDescription(d.description || '');
          setPortfolioSummary(d.portfolioSummary || '');
          setPortfolioUrl(d.portfolioUrl || '');

          const [cSnap, dSnap] = await Promise.all([
            getDoc(doc(db, 'serviceProviderContacts', provDoc.id)).catch(() => null),
            getDoc(doc(db, 'serviceProviderDocs', provDoc.id)).catch(() => null),
          ]);
          if (cSnap?.exists()) {
            const c = cSnap.data() as ServiceProviderContactPrivate;
            setContactName(c.contactName || '');
            setPhone(c.phone || '');
            setWhatsapp(c.whatsapp || '');
            setEmail(c.email || '');
            setPhysicalAddress(c.physicalAddress || '');
          }
          if (dSnap?.exists()) {
            const docData = dSnap.data() as ServiceProviderDocsPrivate;
            setNationalIdNumber(docData.nationalIdNumber || '');
            setIdDocUrl(docData.idDocUrl || '');
            setPoliceClearanceRef(docData.policeClearanceRef || '');
            setPoliceDocUrl(docData.policeDocUrl || '');
            setCompanyProfileSummary(docData.companyProfileSummary || '');
            setCompanyProfileUrl(docData.companyProfileUrl || '');
            setCertificateOfIncRef(docData.certificateOfIncRef || '');
            setCertificateOfIncUrl(docData.certificateOfIncUrl || '');
            setPortfolioSummary(docData.portfolioSummary || d.portfolioSummary || '');
            setPortfolioUrl(docData.portfolioUrl || d.portfolioUrl || '');
            setPortfolioDocUrl(docData.portfolioDocUrl || '');
            setAdminNotes(docData.adminReviewNotes || '');
          }
        }
        setBookings(bookSnap.docs.map((x) => ({id: x.id, ...x.data()}) as ServiceBooking));
      })
      .catch(() => {});
  }, [firebaseUser]);

  const handleFileUpload = async (file: File | undefined, setter: (val: string) => void) => {
    if (!file) return;
    setError('');
    try {
      const compressed = await compressVerificationImage(file);
      setter(compressed);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to process image.');
    }
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    if (!firebaseUser || !profile) return;
    if (!phone.trim() || !whatsapp.trim() || !physicalAddress.trim()) {
      setError('Please provide your traceable phone, WhatsApp, and physical address.');
      return;
    }
    setSaving(true);
    setError('');
    setSaved('');
    const targetId = existingId || firebaseUser.uid;
    const providerCode = existingCode || profile.accountCode || formatCode('ZMC-PRO');

    const idSubmitted = Boolean(nationalIdNumber.trim() || idDocUrl.trim());
    const policeClearanceSubmitted = Boolean(policeClearanceRef.trim() || policeDocUrl.trim());
    const companyProfileSubmitted =
      supplierType === 'Company' &&
      Boolean(companyProfileSummary.trim() || companyProfileUrl.trim());
    const certificateOfIncSubmitted =
      supplierType === 'Company' &&
      Boolean(certificateOfIncRef.trim() || certificateOfIncUrl.trim());
    const portfolioSubmitted = Boolean(
      portfolioSummary.trim() || portfolioUrl.trim() || portfolioDocUrl.trim(),
    );

    const hasAllRequired =
      idSubmitted &&
      policeClearanceSubmitted &&
      portfolioSubmitted &&
      (supplierType === 'Individual' || (companyProfileSubmitted && certificateOfIncSubmitted));

    const nextStatus = currentVerified
      ? undefined
      : hasAllRequired
        ? 'Documents Under Review'
        : 'Pending Verification';

    try {
      if (existingId) {
        await updateDoc(doc(db, 'serviceProviders', targetId), {
          businessName: businessName.trim().slice(0, 120),
          ownerName: profile.displayName,
          supplierType,
          category,
          city: city.trim().slice(0, 80),
          suburb: suburb.trim().slice(0, 80),
          basePrice: Number(basePrice) || 0,
          unit: unit.trim().slice(0, 40),
          description: description.trim().slice(0, 500),
          availability: 'Mon – Sat',
          portfolioSummary: portfolioSummary.trim().slice(0, 500),
          portfolioUrl: portfolioUrl.trim().slice(0, 500),
          idSubmitted,
          policeClearanceSubmitted,
          companyProfileSubmitted,
          certificateOfIncSubmitted,
          portfolioSubmitted,
          ...(nextStatus ? {verificationStatus: nextStatus} : {}),
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(doc(db, 'serviceProviders', targetId), {
          ownerUid: firebaseUser.uid,
          providerCode,
          businessName: businessName.trim().slice(0, 120),
          ownerName: profile.displayName,
          supplierType,
          category,
          city: city.trim().slice(0, 80),
          suburb: suburb.trim().slice(0, 80),
          basePrice: Number(basePrice) || 0,
          unit: unit.trim().slice(0, 40),
          description: description.trim().slice(0, 500),
          availability: 'Mon – Sat',
          portfolioSummary: portfolioSummary.trim().slice(0, 500),
          portfolioUrl: portfolioUrl.trim().slice(0, 500),
          verificationStatus: nextStatus || 'Pending Verification',
          idSubmitted,
          policeClearanceSubmitted,
          companyProfileSubmitted,
          certificateOfIncSubmitted,
          portfolioSubmitted,
          idVerified: false,
          policeClearanceVerified: false,
          companyProfileVerified: false,
          certificateOfIncVerified: false,
          portfolioVerified: false,
          verified: false,
          ratingAvg: 0,
          reviewCount: 0,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        setExistingId(targetId);
        setExistingCode(providerCode);
      }

      await setDoc(doc(db, 'serviceProviderContacts', targetId), {
        ownerUid: firebaseUser.uid,
        providerCode,
        contactName: (contactName || profile.displayName).trim().slice(0, 120),
        phone: phone.trim().slice(0, 40),
        whatsapp: whatsapp.trim().slice(0, 40),
        email: (email || profile.email || '').trim().slice(0, 200),
        physicalAddress: physicalAddress.trim().slice(0, 240),
        updatedAt: serverTimestamp(),
      });

      await setDoc(doc(db, 'serviceProviderDocs', targetId), {
        ownerUid: firebaseUser.uid,
        providerCode,
        supplierType,
        nationalIdNumber: nationalIdNumber.trim().slice(0, 60),
        idDocUrl: idDocUrl.trim(),
        policeClearanceRef: policeClearanceRef.trim().slice(0, 80),
        policeDocUrl: policeDocUrl.trim(),
        companyProfileSummary: companyProfileSummary.trim().slice(0, 600),
        companyProfileUrl: companyProfileUrl.trim(),
        certificateOfIncRef: certificateOfIncRef.trim().slice(0, 80),
        certificateOfIncUrl: certificateOfIncUrl.trim(),
        portfolioSummary: portfolioSummary.trim().slice(0, 600),
        portfolioUrl: portfolioUrl.trim().slice(0, 500),
        portfolioDocUrl: portfolioDocUrl.trim(),
        adminReviewNotes: adminNotes.trim().slice(0, 500),
        updatedAt: serverTimestamp(),
      });

      if (nextStatus) setCurrentStatus(nextStatus);
      setSaved(
        hasAllRequired
          ? 'Profile & all verification documents submitted! ZMC will review and verify your badge shortly.'
          : 'Listing saved. Submit the remaining mandatory documents to complete verification.',
      );
    } catch (err) {
      setError('Could not save your supplier profile. Check your document sizes/links and try again.');
      handleFirestoreError(err, OperationType.WRITE, `serviceProviders/${targetId}`);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-zmc-line bg-zmc-canvas p-4">
        <div>
          <div className="text-xs font-semibold uppercase tracking-wide text-zmc-ink-muted">
            Supplier Verification Status
          </div>
          <div
            className={`font-display text-lg font-bold ${
              currentVerified ? 'text-zmc-green' : 'text-zmc-orange'
            }`}
          >
            {currentStatus}
          </div>
          {adminNotes && (
            <p className="mt-1 text-xs text-zmc-ink-secondary">
              <strong>Reviewer note:</strong> {adminNotes}
            </p>
          )}
        </div>
        <div className="rounded-lg border border-zmc-line bg-zmc-surface px-4 py-2 text-xs text-zmc-ink-secondary">
          <strong className="text-zmc-ink">ZMC Job Fee Policy:</strong> Minimum{' '}
          <strong className="text-zmc-orange">{formatMoney(minJobFee)}</strong> per job &amp;{' '}
          <strong className="text-zmc-green">{commPct}%</strong> of the invoice.
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <form
          onSubmit={handleSave}
          className="space-y-5 rounded-xl border border-zmc-line bg-zmc-surface p-6 lg:col-span-7"
        >
          <h2 className="font-display text-xl font-bold text-zmc-ink">
            Supplier Listing &amp; Mandatory Verification
          </h2>

          {/* Individual vs Company */}
          <div className="grid grid-cols-2 gap-2">
            {(['Individual', 'Company'] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setSupplierType(t)}
                className={`rounded-lg border px-3 py-2 text-xs font-semibold cursor-pointer ${
                  supplierType === t
                    ? 'border-zmc-orange bg-zmc-orange text-white'
                    : 'border-zmc-line bg-zmc-canvas text-zmc-ink-secondary'
                }`}
              >
                {t === 'Company' ? 'Registered Company' : 'Individual Specialist'}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <input
              required
              value={businessName}
              onChange={(e) => setBusinessName(e.target.value)}
              placeholder="Business / Trading Name *"
              className="rounded-lg border border-zmc-line px-3 py-2 text-sm"
            />
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="rounded-lg border border-zmc-line bg-zmc-surface px-3 py-2 text-sm"
            >
              {HOME_SERVICE_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
            <select
              value={city}
              onChange={(e) => setCity(e.target.value)}
              className="rounded-lg border border-zmc-line bg-zmc-surface px-3 py-2 text-sm"
            >
              {ZIMBABWE_CITIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
            <input
              required
              value={suburb}
              onChange={(e) => setSuburb(e.target.value)}
              placeholder="Suburb / Area *"
              className="rounded-lg border border-zmc-line px-3 py-2 text-sm"
            />
            <input
              type="number"
              min={0}
              value={basePrice}
              onChange={(e) => setBasePrice(Number(e.target.value))}
              placeholder="Starting price ($)"
              className="rounded-lg border border-zmc-line px-3 py-2 font-mono text-sm"
            />
            <input
              value={unit}
              onChange={(e) => setUnit(e.target.value)}
              placeholder="per visit / per hour"
              className="rounded-lg border border-zmc-line px-3 py-2 text-sm"
            />
          </div>

          <textarea
            rows={2}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Describe your tools, team, service area, and typical turnaround..."
            className="w-full rounded-lg border border-zmc-line p-2.5 text-sm"
          />

          {/* Traceable Private Contact */}
          <div className="rounded-lg border border-zmc-line bg-zmc-canvas p-4 space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wide text-zmc-ink">
              Traceable Contact Details (Protected behind $5/day or $20/mo Client Pass)
            </h3>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <input
                required
                value={contactName}
                onChange={(e) => setContactName(e.target.value)}
                placeholder="Contact Person Full Name *"
                className="rounded-lg border border-zmc-line bg-zmc-surface px-3 py-2 text-sm"
              />
              <input
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="Phone Number *"
                className="rounded-lg border border-zmc-line bg-zmc-surface px-3 py-2 text-sm"
              />
              <input
                required
                value={whatsapp}
                onChange={(e) => setWhatsapp(e.target.value)}
                placeholder="WhatsApp Number *"
                className="rounded-lg border border-zmc-line bg-zmc-surface px-3 py-2 text-sm"
              />
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Business Email"
                className="rounded-lg border border-zmc-line bg-zmc-surface px-3 py-2 text-sm"
              />
            </div>
            <input
              required
              value={physicalAddress}
              onChange={(e) => setPhysicalAddress(e.target.value)}
              placeholder="Physical Workshop / Office / Residential Address *"
              className="w-full rounded-lg border border-zmc-line bg-zmc-surface px-3 py-2 text-sm"
            />
          </div>

          {/* Mandatory Confidential Documents */}
          <div className="rounded-lg border border-zmc-orange/30 bg-zmc-canvas p-4 space-y-4">
            <div>
              <h3 className="text-xs font-bold uppercase tracking-wide text-zmc-ink">
                Confidential Verification Documents (Admin Eyes Only)
              </h3>
              <p className="text-[11px] text-zmc-ink-muted">
                Clients never see your private ID or Police Clearance scans — only ZMC Admins review
                them to award your Verified &amp; Traceable badge.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-zmc-ink">National ID *</label>
                <input
                  value={nationalIdNumber}
                  onChange={(e) => setNationalIdNumber(e.target.value)}
                  placeholder="e.g. 63-123456-A-42"
                  className="w-full rounded-lg border border-zmc-line bg-zmc-surface px-3 py-1.5 text-xs"
                />
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={(e) => void handleFileUpload(e.target.files?.[0], setIdDocUrl)}
                  className="w-full text-[11px] text-zmc-ink-muted"
                />
                {idDocUrl && (
                  <div className="text-[10px] font-semibold text-zmc-green">ID copy attached ✓</div>
                )}
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-zmc-ink">Police Clearance *</label>
                <input
                  value={policeClearanceRef}
                  onChange={(e) => setPoliceClearanceRef(e.target.value)}
                  placeholder="Clearance ref / issue date"
                  className="w-full rounded-lg border border-zmc-line bg-zmc-surface px-3 py-1.5 text-xs"
                />
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={(e) => void handleFileUpload(e.target.files?.[0], setPoliceDocUrl)}
                  className="w-full text-[11px] text-zmc-ink-muted"
                />
                {policeDocUrl && (
                  <div className="text-[10px] font-semibold text-zmc-green">Clearance attached ✓</div>
                )}
              </div>
            </div>

            {supplierType === 'Company' && (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 pt-2 border-t border-zmc-line">
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-zmc-ink">
                    Company Profile * (Companies)
                  </label>
                  <input
                    value={companyProfileSummary}
                    onChange={(e) => setCompanyProfileSummary(e.target.value)}
                    placeholder="Key services, years operating & link"
                    className="w-full rounded-lg border border-zmc-line bg-zmc-surface px-3 py-1.5 text-xs"
                  />
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={(e) => void handleFileUpload(e.target.files?.[0], setCompanyProfileUrl)}
                    className="w-full text-[11px] text-zmc-ink-muted"
                  />
                  {companyProfileUrl && (
                    <div className="text-[10px] font-semibold text-zmc-green">Profile attached ✓</div>
                  )}
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-zmc-ink">
                    Certificate of Incorporation * (Companies)
                  </label>
                  <input
                    value={certificateOfIncRef}
                    onChange={(e) => setCertificateOfIncRef(e.target.value)}
                    placeholder="Company Reg / CR number"
                    className="w-full rounded-lg border border-zmc-line bg-zmc-surface px-3 py-1.5 text-xs"
                  />
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={(e) => void handleFileUpload(e.target.files?.[0], setCertificateOfIncUrl)}
                    className="w-full text-[11px] text-zmc-ink-muted"
                  />
                  {certificateOfIncUrl && (
                    <div className="text-[10px] font-semibold text-zmc-green">Certificate attached ✓</div>
                  )}
                </div>
              </div>
            )}

            <div className="space-y-1.5 pt-2 border-t border-zmc-line">
              <label className="text-xs font-semibold text-zmc-ink">
                Portfolio / Past Work Samples *
              </label>
              <textarea
                rows={2}
                value={portfolioSummary}
                onChange={(e) => setPortfolioSummary(e.target.value)}
                placeholder="Summarize completed projects, client types, or past work..."
                className="w-full rounded-lg border border-zmc-line bg-zmc-surface px-3 py-1.5 text-xs"
              />
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <input
                  value={portfolioUrl}
                  onChange={(e) => setPortfolioUrl(e.target.value)}
                  placeholder="Portfolio link (https://... optional)"
                  className="rounded-lg border border-zmc-line bg-zmc-surface px-3 py-1.5 text-xs"
                />
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={(e) => void handleFileUpload(e.target.files?.[0], setPortfolioDocUrl)}
                  className="text-[11px] text-zmc-ink-muted"
                />
              </div>
              {portfolioDocUrl && (
                <div className="text-[10px] font-semibold text-zmc-green">Portfolio photo attached ✓</div>
              )}
            </div>
          </div>

          {error && <p className="text-xs text-red-600">{error}</p>}
          {saved && <p className="text-xs font-medium text-zmc-green">{saved}</p>}

          <button
            type="submit"
            disabled={saving}
            className="rounded-lg bg-zmc-orange px-5 py-2.5 text-sm font-semibold text-white hover:bg-zmc-orange-hover disabled:opacity-60 cursor-pointer"
          >
            {saving ? 'Submitting...' : 'Save Listing & Submit for Verification'}
          </button>
        </form>

        <div className="rounded-xl border border-zmc-line bg-zmc-surface p-6 lg:col-span-5">
          <h2 className="font-display text-xl font-bold text-zmc-ink">
            Incoming Bookings &amp; Quotes ({bookings.length})
          </h2>
          <p className="mt-1 text-xs text-zmc-ink-muted">
            Platform fee per booked job: minimum {formatMoney(minJobFee)} &amp; {commPct}% of the
            invoice (whichever is higher).
          </p>
          {bookings.length === 0 ? (
            <p className="mt-4 text-sm text-zmc-ink-muted">No customer bookings yet.</p>
          ) : (
            <div className="mt-4 divide-y divide-zmc-line">
              {bookings.map((b) => {
                const price = Number(b.quotedPrice || 0);
                const fee = calculateHomeServiceFee(
                  price,
                  Number(b.commissionPercent ?? commPct),
                  Number(b.minFeeAmount ?? minJobFee),
                );
                return (
                  <div key={b.id} className="py-3 text-sm space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-zmc-ink">{b.customerName}</span>
                      <span className="text-xs font-medium text-zmc-green">{b.status}</span>
                    </div>
                    <p className="text-xs text-zmc-ink-muted">
                      {b.location} · {b.preferredDate}
                    </p>
                    <p className="text-xs font-mono text-zmc-ink-secondary">
                      Quote: {formatMoney(price)} · ZMC fee:{' '}
                      <strong className="text-zmc-orange">{formatMoney(fee)}</strong>
                    </p>
                    {b.notes && <p className="text-xs text-zmc-ink-secondary">{b.notes}</p>}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function UserTransactionsPanel({uid}: {uid: string}) {
  const [txs, setTxs] = useState<TransactionRecord[]>([]);

  useEffect(() => {
    getDocs(query(collection(db, 'transactions'), where('ownerUid', '==', uid), limit(50)))
      .then((snap) => setTxs(snap.docs.map((d) => ({id: d.id, ...d.data()}) as TransactionRecord)))
      .catch(() => {});
  }, [uid]);

  return (
    <div className="rounded-xl border border-zmc-line bg-zmc-surface p-6">
      <h2 className="font-display text-lg font-bold text-zmc-ink">My Payment History</h2>
      {txs.length === 0 ? (
        <p className="mt-3 text-sm text-zmc-ink-muted">No payments recorded yet.</p>
      ) : (
        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-zmc-line text-xs text-zmc-ink-muted">
                <th className="py-2 pr-4">TX ID</th>
                <th className="py-2 pr-4">Category</th>
                <th className="py-2 pr-4">Gateway</th>
                <th className="py-2 pr-4">Reference</th>
                <th className="py-2 pr-4 text-right">Amount</th>
                <th className="py-2 text-right">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zmc-line">
              {txs.map((t) => (
                <tr key={t.id}>
                  <td className="py-2.5 pr-4 font-mono text-xs">{t.txCode}</td>
                  <td className="py-2.5 pr-4">{t.category}</td>
                  <td className="py-2.5 pr-4">{t.gateway}</td>
                  <td className="py-2.5 pr-4 font-mono text-xs">{t.reference || '—'}</td>
                  <td className="py-2.5 pr-4 text-right font-mono font-semibold tabular-nums">
                    {formatMoney(t.amount, t.currency)}
                  </td>
                  <td className="py-2.5 text-right text-xs font-semibold capitalize">
                    <span className={t.status === 'paid' ? 'text-zmc-green' : 'text-zmc-orange'}>
                      {t.status}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
