import {useEffect, useState, type FormEvent} from 'react';
import {
  CheckCircle2,
  ExternalLink,
  FileText,
  FolderKanban,
  Plus,
  RotateCcw,
  Sparkles,
  Tag,
  Trash2,
  X,
} from 'lucide-react';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import {db, handleFirestoreError, OperationType} from '../../lib/firebase';
import {useAuth} from '../../context/AuthContext';
import {
  DEFAULT_CATEGORIES_SETTINGS,
  DEFAULT_CMS_SETTINGS,
  formatMoney,
  safeExternalUrl,
} from '../../lib/constants';
import type {
  AdBanner,
  AiSettings,
  CmsSettings,
  EmployeePublic,
  Job,
  ReviewRecord,
  ServiceProvider,
} from '../../types/zmc';

/* -------------------------------------------------------------------------- */
/* Categories & Unified Moderation                                            */
/* -------------------------------------------------------------------------- */
interface CatModProps {
  jobs: Job[];
  reviews: ReviewRecord[];
  employees: EmployeePublic[];
  providers: ServiceProvider[];
  onReload: () => Promise<void>;
  onOpenEmployeeReview: (emp: EmployeePublic) => void;
}

export function AdminCategoriesModerationSection({
  jobs,
  reviews,
  employees,
  providers,
  onReload,
  onOpenEmployeeReview,
}: CatModProps) {
  const {firebaseUser, profile, categories, refreshSettings} = useAuth();
  const [domList, setDomList] = useState<string[]>(categories.domesticCategories);
  const [svcList, setSvcList] = useState<string[]>(categories.homeServiceCategories);
  const [newDom, setNewDom] = useState('');
  const [newSvc, setNewSvc] = useState('');
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState('');

  useEffect(() => {
    setDomList(categories.domesticCategories);
    setSvcList(categories.homeServiceCategories);
  }, [categories]);

  const pendingJobs = jobs.filter((j) => j.status === 'Pending approval');
  const flaggedReviews = reviews.filter((r) => r.status === 'flagged');
  const unverifiedEmps = employees.filter((e) => e.verificationStatus === 'Unverified');
  const unverifiedProviders = providers.filter((p) => !p.verified);

  const handleSaveCategories = async () => {
    if (!firebaseUser || !profile || domList.length === 0 || svcList.length === 0) return;
    setSaving(true);
    setSavedMsg('');
    try {
      await setDoc(doc(db, 'settings', 'categories'), {
        domesticCategories: domList.slice(0, 40),
        homeServiceCategories: svcList.slice(0, 40),
        updatedBy: profile.email,
        updatedAt: serverTimestamp(),
      });
      await addDoc(collection(db, 'auditLogs'), {
        changedByUid: firebaseUser.uid,
        changedByEmail: profile.email,
        action: 'Updated platform categories',
        settingKey: 'settings/categories',
        oldValue: `${categories.domesticCategories.length} dom / ${categories.homeServiceCategories.length} svc`,
        newValue: `${domList.length} dom / ${svcList.length} svc`,
        createdAt: serverTimestamp(),
      });
      await refreshSettings();
      setSavedMsg('Categories updated live across the site.');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'settings/categories');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-2xl font-bold text-zmc-ink flex items-center gap-2">
          <FolderKanban className="h-5 w-5 text-zmc-orange" />
          Categories &amp; Moderation
        </h2>
        <p className="text-sm text-zmc-ink-muted">
          Manage platform categories and clear pending jobs, flagged reviews, and unverified accounts.
        </p>
      </div>

      {/* Unified Moderation Queue */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="rounded-xl border border-zmc-line bg-zmc-surface p-5 space-y-3">
          <h3 className="font-display text-base font-bold text-zmc-ink">
            Pending Job Approvals ({pendingJobs.length})
          </h3>
          {pendingJobs.length === 0 ? (
            <p className="text-xs text-zmc-ink-muted">All posted vacancies have been reviewed.</p>
          ) : (
            <div className="divide-y divide-zmc-line">
              {pendingJobs.map((j) => (
                <div key={j.id} className="flex items-center justify-between gap-2 py-2.5 text-xs">
                  <div>
                    <div className="font-semibold text-zmc-ink">{j.title}</div>
                    <div className="text-zmc-ink-muted">
                      {j.employerName} · {j.city}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      void updateDoc(doc(db, 'jobs', j.id), {
                        status: 'Active',
                        updatedAt: serverTimestamp(),
                      }).then(onReload)
                    }
                    className="rounded-md bg-zmc-green px-2.5 py-1 font-semibold text-white cursor-pointer"
                  >
                    Approve
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-xl border border-zmc-line bg-zmc-surface p-5 space-y-3">
          <h3 className="font-display text-base font-bold text-zmc-ink">
            Flagged Reviews ({flaggedReviews.length})
          </h3>
          {flaggedReviews.length === 0 ? (
            <p className="text-xs text-zmc-ink-muted">No reviews currently flagged for dispute.</p>
          ) : (
            <div className="divide-y divide-zmc-line">
              {flaggedReviews.map((r) => (
                <div key={r.id} className="py-2.5 text-xs space-y-1.5">
                  <div className="font-semibold text-zmc-ink">
                    {r.reviewerName} → {r.targetName} ({r.overallRating}/5)
                  </div>
                  <p className="text-zmc-ink-secondary line-clamp-2">“{r.comment}”</p>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        void updateDoc(doc(db, 'reviews', r.id), {status: 'published'}).then(
                          onReload,
                        )
                      }
                      className="rounded bg-zmc-green px-2 py-0.5 font-semibold text-white cursor-pointer"
                    >
                      Restore
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        void updateDoc(doc(db, 'reviews', r.id), {status: 'hidden'}).then(onReload)
                      }
                      className="rounded border border-zmc-line px-2 py-0.5 font-semibold cursor-pointer"
                    >
                      Hide
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-xl border border-zmc-line bg-zmc-surface p-5 space-y-3">
          <h3 className="font-display text-base font-bold text-zmc-ink">
            Unverified Workers ({unverifiedEmps.length})
          </h3>
          {unverifiedEmps.length === 0 ? (
            <p className="text-xs text-zmc-ink-muted">Every worker has at least initial verification.</p>
          ) : (
            <div className="divide-y divide-zmc-line max-h-56 overflow-y-auto">
              {unverifiedEmps.map((e) => (
                <div key={e.id} className="flex items-center justify-between gap-2 py-2.5 text-xs">
                  <div>
                    <div className="font-semibold text-zmc-ink">{e.displayName}</div>
                    <div className="text-zmc-ink-muted">
                      {e.category} · {e.city}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onOpenEmployeeReview(e)}
                    className="rounded-md border border-zmc-line px-2.5 py-1 font-semibold hover:border-zmc-orange cursor-pointer"
                  >
                    Inspect
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-xl border border-zmc-line bg-zmc-surface p-5 space-y-3">
          <h3 className="font-display text-base font-bold text-zmc-ink">
            Unverified Service Providers ({unverifiedProviders.length})
          </h3>
          {unverifiedProviders.length === 0 ? (
            <p className="text-xs text-zmc-ink-muted">All home service providers are verified.</p>
          ) : (
            <div className="divide-y divide-zmc-line">
              {unverifiedProviders.map((p) => (
                <div key={p.id} className="flex items-center justify-between gap-2 py-2.5 text-xs">
                  <div>
                    <div className="font-semibold text-zmc-ink">{p.businessName}</div>
                    <div className="text-zmc-ink-muted">
                      {p.category} · {p.city}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      void updateDoc(doc(db, 'serviceProviders', p.id), {
                        verified: true,
                        verificationStatus: 'Verified & Traceable',
                        updatedAt: serverTimestamp(),
                      }).then(onReload)
                    }
                    className="rounded-md bg-zmc-green px-2.5 py-1 font-semibold text-white cursor-pointer"
                  >
                    Verify
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Category Manager */}
      <div className="rounded-xl border border-zmc-line bg-zmc-surface p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-display text-lg font-bold text-zmc-ink">
            Managed Platform Categories
          </h3>
          <button
            type="button"
            onClick={() => {
              setDomList([...DEFAULT_CATEGORIES_SETTINGS.domesticCategories]);
              setSvcList([...DEFAULT_CATEGORIES_SETTINGS.homeServiceCategories]);
            }}
            className="inline-flex items-center gap-1 rounded-lg border border-zmc-line px-3 py-1 text-xs font-semibold hover:bg-zmc-canvas cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset Defaults
          </button>
        </div>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          {/* Domestic categories */}
          <div className="space-y-3">
            <div className="text-xs font-semibold text-zmc-ink uppercase tracking-wide">
              Domestic Worker Categories ({domList.length})
            </div>
            <div className="flex gap-2">
              <input
                value={newDom}
                onChange={(e) => setNewDom(e.target.value)}
                placeholder="Add category (e.g. Estate Manager)"
                className="flex-1 rounded-lg border border-zmc-line px-3 py-1.5 text-sm"
              />
              <button
                type="button"
                onClick={() => {
                  const clean = newDom.trim();
                  if (clean && !domList.includes(clean)) {
                    setDomList((prev) => [...prev, clean]);
                    setNewDom('');
                  }
                }}
                className="inline-flex items-center gap-1 rounded-lg bg-zmc-orange px-3 py-1.5 text-xs font-semibold text-white cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                Add
              </button>
            </div>
            <div className="flex flex-wrap gap-2">
              {domList.map((c) => (
                <span
                  key={c}
                  className="inline-flex items-center gap-1.5 rounded-md border border-zmc-line bg-zmc-canvas px-2.5 py-1 text-xs font-medium text-zmc-ink"
                >
                  {c}
                  <button
                    type="button"
                    aria-label={`Remove ${c}`}
                    onClick={() => setDomList((prev) => prev.filter((item) => item !== c))}
                    className="text-zmc-ink-muted hover:text-red-600 cursor-pointer"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </span>
              ))}
            </div>
          </div>

          {/* Home service categories */}
          <div className="space-y-3">
            <div className="text-xs font-semibold text-zmc-ink uppercase tracking-wide">
              Home Service Categories ({svcList.length})
            </div>
            <div className="flex gap-2">
              <input
                value={newSvc}
                onChange={(e) => setNewSvc(e.target.value)}
                placeholder="Add service (e.g. Solar Maintenance)"
                className="flex-1 rounded-lg border border-zmc-line px-3 py-1.5 text-sm"
              />
              <button
                type="button"
                onClick={() => {
                  const clean = newSvc.trim();
                  if (clean && !svcList.includes(clean)) {
                    setSvcList((prev) => [...prev, clean]);
                    setNewSvc('');
                  }
                }}
                className="inline-flex items-center gap-1 rounded-lg bg-zmc-green px-3 py-1.5 text-xs font-semibold text-white cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                Add
              </button>
            </div>
            <div className="flex flex-wrap gap-2">
              {svcList.map((c) => (
                <span
                  key={c}
                  className="inline-flex items-center gap-1.5 rounded-md border border-zmc-line bg-zmc-canvas px-2.5 py-1 text-xs font-medium text-zmc-ink"
                >
                  {c}
                  <button
                    type="button"
                    aria-label={`Remove ${c}`}
                    onClick={() => setSvcList((prev) => prev.filter((item) => item !== c))}
                    className="text-zmc-ink-muted hover:text-red-600 cursor-pointer"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </span>
              ))}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            disabled={saving}
            onClick={() => void handleSaveCategories()}
            className="rounded-lg bg-zmc-ink px-5 py-2 text-sm font-semibold text-white disabled:opacity-60 cursor-pointer"
          >
            {saving ? 'Saving...' : 'Save Categories Live'}
          </button>
          {savedMsg && (
            <span className="inline-flex items-center gap-1 text-xs font-semibold text-zmc-green">
              <CheckCircle2 className="h-4 w-4" />
              {savedMsg}
            </span>
          )}
        </div>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Monetisation & Ads                                                         */
/* -------------------------------------------------------------------------- */
interface AdsProps {
  ads: AdBanner[];
  featuredCount: number;
  onReload: () => Promise<void>;
  onJumpToPricing: () => void;
}

export function AdminMonetisationAdsSection({
  ads,
  featuredCount,
  onReload,
  onJumpToPricing,
}: AdsProps) {
  const {profile, settings} = useAuth();
  const [title, setTitle] = useState('');
  const [sponsor, setSponsor] = useState('');
  const [description, setDescription] = useState('');
  const [slot, setSlot] = useState<AdBanner['slot']>('homepage_banner');
  const [ctaLabel, setCtaLabel] = useState('Learn More');
  const [targetUrl, setTargetUrl] = useState('https://');
  const [pricePaid, setPricePaid] = useState(0);
  const [expiresAt, setExpiresAt] = useState('');
  const [saving, setSaving] = useState(false);

  const totalAdRevenue = ads.reduce((sum, a) => sum + Number(a.pricePaid || 0), 0);
  const activeAdsCount = ads.filter((a) => a.active).length;

  const handleCreateAd = async (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !sponsor.trim() || !targetUrl.trim() || !profile) return;
    setSaving(true);
    try {
      await addDoc(collection(db, 'ads'), {
        title: title.trim().slice(0, 120),
        description: description.trim().slice(0, 280),
        sponsor: sponsor.trim().slice(0, 100),
        slot,
        ctaLabel: ctaLabel.trim().slice(0, 40) || 'Learn More',
        targetUrl: safeExternalUrl(targetUrl).slice(0, 300),
        pricePaid: Number(pricePaid || 0),
        active: true,
        expiresAt: expiresAt.slice(0, 30),
        createdBy: profile.email,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setTitle('');
      setSponsor('');
      setDescription('');
      setPricePaid(0);
      setTargetUrl('https://');
      await onReload();
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'ads');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl font-bold text-zmc-ink flex items-center gap-2">
            <Tag className="h-5 w-5 text-zmc-orange" />
            Monetisation &amp; Sponsored Ads
          </h2>
          <p className="text-sm text-zmc-ink-muted">
            Control sponsored partner banners, ad slots, and review current revenue rates.
          </p>
        </div>
        <button
          type="button"
          onClick={onJumpToPricing}
          className="rounded-lg border border-zmc-line bg-zmc-surface px-3.5 py-2 text-xs font-semibold hover:border-zmc-orange cursor-pointer"
        >
          Edit Fee Schedule →
        </button>
      </div>

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="rounded-xl border border-zmc-line bg-zmc-surface p-4">
          <div className="text-xs text-zmc-ink-muted">Employer View Fee (cred. to {settings.placementFeePercent}%)</div>
          <div className="mt-1 font-mono text-2xl font-bold text-zmc-ink tabular-nums">
            {formatMoney(settings.employerSubPrice, settings.currency)}
          </div>
          <div className="text-[11px] text-zmc-ink-muted">{settings.subscriptionDays} days access</div>
        </div>
        <div className="rounded-xl border border-zmc-line bg-zmc-surface p-4">
          <div className="text-xs text-zmc-ink-muted">Employee Admin Fee (non-ref.)</div>
          <div className="mt-1 font-mono text-2xl font-bold text-zmc-orange tabular-nums">
            {formatMoney(settings.employeeSubPrice, settings.currency)}
          </div>
          <div className="text-[11px] text-zmc-ink-muted">{featuredCount} featured · {settings.employeePlacementFeePercent ?? 26}% 1st salary fee</div>
        </div>
        <div className="rounded-xl border border-zmc-line bg-zmc-surface p-4">
          <div className="text-xs text-zmc-ink-muted">Active Sponsored Ads</div>
          <div className="mt-1 font-mono text-2xl font-bold text-zmc-green tabular-nums">
            {activeAdsCount} / {ads.length}
          </div>
          <div className="text-[11px] text-zmc-ink-muted">Job Ad Fee: {formatMoney(settings.jobAdFee, settings.currency)}</div>
        </div>
        <div className="rounded-xl border border-zmc-line bg-zmc-surface p-4">
          <div className="text-xs text-zmc-ink-muted">Sponsored Ad Revenue</div>
          <div className="mt-1 font-mono text-2xl font-bold text-zmc-green tabular-nums">
            {formatMoney(totalAdRevenue, settings.currency)}
          </div>
          <div className="text-[11px] text-zmc-ink-muted">Recorded across campaigns</div>
        </div>
      </div>

      <form
        onSubmit={handleCreateAd}
        className="rounded-xl border border-zmc-line bg-zmc-surface p-6 space-y-4"
      >
        <h3 className="font-display text-lg font-bold text-zmc-ink">Create Sponsored Banner</h3>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <input
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Headline (e.g. Solar Geyser Specials)"
            className="rounded-lg border border-zmc-line px-3 py-2 text-sm"
          />
          <input
            required
            value={sponsor}
            onChange={(e) => setSponsor(e.target.value)}
            placeholder="Sponsor Name"
            className="rounded-lg border border-zmc-line px-3 py-2 text-sm"
          />
          <select
            value={slot}
            onChange={(e) => setSlot(e.target.value as AdBanner['slot'])}
            className="rounded-lg border border-zmc-line bg-zmc-surface px-3 py-2 text-sm"
          >
            <option value="homepage_banner">Homepage Banner</option>
            <option value="workers_top">Find Workers Top</option>
            <option value="jobs_top">Find Jobs Top</option>
            <option value="services_top">Home Services Top</option>
          </select>
          <input
            required
            value={targetUrl}
            onChange={(e) => setTargetUrl(e.target.value)}
            placeholder="https://sponsor.co.zw"
            className="rounded-lg border border-zmc-line px-3 py-2 text-sm"
          />
          <input
            value={ctaLabel}
            onChange={(e) => setCtaLabel(e.target.value)}
            placeholder="CTA Label (e.g. Get Quote)"
            className="rounded-lg border border-zmc-line px-3 py-2 text-sm"
          />
          <input
            type="number"
            min={0}
            value={pricePaid}
            onChange={(e) => setPricePaid(Number(e.target.value))}
            placeholder="Ad Fee Paid ($)"
            className="rounded-lg border border-zmc-line px-3 py-2 font-mono text-sm"
          />
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <input
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Short sponsored message..."
            className="rounded-lg border border-zmc-line px-3 py-2 text-sm sm:col-span-2"
          />
          <input
            type="date"
            value={expiresAt}
            onChange={(e) => setExpiresAt(e.target.value)}
            className="rounded-lg border border-zmc-line px-3 py-2 text-sm"
          />
        </div>
        <button
          type="submit"
          disabled={saving}
          className="rounded-lg bg-zmc-orange px-5 py-2 text-sm font-semibold text-white hover:bg-zmc-orange-hover disabled:opacity-60 cursor-pointer"
        >
          {saving ? 'Publishing...' : 'Publish Ad Campaign'}
        </button>
      </form>

      <div className="rounded-xl border border-zmc-line bg-zmc-surface divide-y divide-zmc-line">
        {ads.length === 0 ? (
          <div className="p-6 text-center text-sm text-zmc-ink-muted">
            No sponsored ads created yet.
          </div>
        ) : (
          ads.map((a) => (
            <div key={a.id} className="flex flex-wrap items-center justify-between gap-3 p-4 text-sm">
              <div className="space-y-0.5 max-w-xl">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-semibold text-zmc-ink">{a.title}</span>
                  <span className="text-xs text-zmc-ink-muted">by {a.sponsor}</span>
                  <span className="font-mono text-[11px] text-zmc-ink-muted">[{a.slot}]</span>
                  <span
                    className={`text-xs font-semibold ${
                      a.active ? 'text-zmc-green' : 'text-zmc-ink-muted'
                    }`}
                  >
                    {a.active ? 'Live' : 'Paused'}
                  </span>
                </div>
                {a.description && <p className="text-xs text-zmc-ink-secondary">{a.description}</p>}
                <div className="flex items-center gap-3 text-xs font-mono text-zmc-ink-muted">
                  <span>{formatMoney(a.pricePaid || 0, settings.currency)}</span>
                  {a.expiresAt && <span>Exp: {a.expiresAt}</span>}
                  <a
                    href={safeExternalUrl(a.targetUrl)}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-zmc-orange hover:underline"
                  >
                    Link <ExternalLink className="h-3 w-3" />
                  </a>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    void updateDoc(doc(db, 'ads', a.id), {
                      active: !a.active,
                      updatedAt: serverTimestamp(),
                    }).then(onReload)
                  }
                  className="rounded-md border border-zmc-line px-2.5 py-1 text-xs font-semibold hover:border-zmc-orange cursor-pointer"
                >
                  {a.active ? 'Pause' : 'Activate'}
                </button>
                <button
                  type="button"
                  aria-label="Delete ad"
                  onClick={() => void deleteDoc(doc(db, 'ads', a.id)).then(onReload)}
                  className="rounded-md border border-red-200 p-1.5 text-red-600 hover:bg-red-50 cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* AI Controls                                                                */
/* -------------------------------------------------------------------------- */
interface AiControlsProps {
  aiSettings: AiSettings;
  onSaved: (next: AiSettings) => void;
}

export function AdminAiControlsSection({aiSettings, onSaved}: AiControlsProps) {
  const {firebaseUser, profile} = useAuth();
  const [form, setForm] = useState<AiSettings>(aiSettings);
  const [status, setStatus] = useState<{configured: boolean; defaultModel: string} | null>(null);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState('');

  useEffect(() => {
    setForm(aiSettings);
  }, [aiSettings]);

  useEffect(() => {
    fetch('/api/admin/ai-status')
      .then((r) => r.json())
      .then((d) => setStatus(d))
      .catch(() => setStatus({configured: false, defaultModel: 'gemini-helium'}));
  }, []);

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    if (!firebaseUser || !profile) return;
    setSaving(true);
    setMsg('');
    try {
      const payload = {
        enabled: form.enabled,
        briefEnabled: form.briefEnabled,
        screeningAssistEnabled: form.screeningAssistEnabled,
        copyAssistEnabled: form.copyAssistEnabled,
        model: form.model,
        tone: form.tone,
        customInstructions: (form.customInstructions || '').slice(0, 600),
        updatedBy: profile.email,
        updatedAt: serverTimestamp(),
      };
      await setDoc(doc(db, 'settings', 'ai'), payload);
      await addDoc(collection(db, 'auditLogs'), {
        changedByUid: firebaseUser.uid,
        changedByEmail: profile.email,
        action: 'Updated AI Controls',
        settingKey: 'settings/ai',
        oldValue: `${aiSettings.model} (${aiSettings.enabled ? 'on' : 'off'})`,
        newValue: `${form.model} (${form.enabled ? 'on' : 'off'})`,
        createdAt: serverTimestamp(),
      });
      onSaved({...form, updatedBy: profile.email});
      setMsg('AI controls saved and applied immediately.');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'settings/ai');
    } finally {
      setSaving(false);
    }
  };

  return (
    <form
      onSubmit={handleSave}
      className="rounded-xl border border-zmc-line bg-zmc-surface p-6 space-y-6"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl font-bold text-zmc-ink flex items-center gap-2">
            <Sparkles className="h-5 w-5 text-zmc-orange" />
            AI Controls &amp; Guardrails
          </h2>
          <p className="text-sm text-zmc-ink-muted">
            Govern server-side Gemini features, model selection, briefing tone, and agency focus.
          </p>
        </div>
        <span
          className={`rounded-md px-3 py-1 text-xs font-semibold ${
            status?.configured
              ? 'bg-emerald-50 text-zmc-green border border-emerald-200'
              : 'bg-orange-50 text-zmc-orange border border-orange-200'
          }`}
        >
          {status?.configured ? 'Server AI Ready' : 'AI Key Pending'}
        </span>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {[
          {key: 'enabled', label: 'Master AI Switch', desc: 'Enable or pause all server-side AI features.'},
          {key: 'briefEnabled', label: 'Overview Executive Brief', desc: 'Show live AI operations summary in Overview.'},
          {key: 'screeningAssistEnabled', label: 'Candidate Screening Hints', desc: 'Allow staff AI summaries on candidate matches.'},
          {key: 'copyAssistEnabled', label: 'Job & Notice Copy Assist', desc: 'Optional writing helper for job descriptions.'},
        ].map((item) => (
          <label
            key={item.key}
            className="flex items-start justify-between gap-3 rounded-lg border border-zmc-line p-4 cursor-pointer"
          >
            <div>
              <div className="text-sm font-semibold text-zmc-ink">{item.label}</div>
              <div className="text-xs text-zmc-ink-muted">{item.desc}</div>
            </div>
            <input
              type="checkbox"
              checked={Boolean(form[item.key as keyof AiSettings])}
              onChange={(e) => setForm((prev) => ({...prev, [item.key]: e.target.checked}))}
              className="mt-1 h-4 w-4 accent-zmc-orange"
            />
          </label>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <label className="block text-xs font-semibold text-zmc-ink">Model Selection</label>
          <select
            value={form.model}
            onChange={(e) => setForm((prev) => ({...prev, model: e.target.value as AiSettings['model']}))}
            className="mt-1 w-full rounded-lg border border-zmc-line bg-zmc-surface px-3 py-2 text-sm"
          >
            <option value="gemini-helium">Gemini Helium (Recommended Balance)</option>
            <option value="gemini-3.5-flash-lite">Gemini 3.5 Flash Lite (Fastest)</option>
          </select>
        </div>
        <div>
          <label className="block text-xs font-semibold text-zmc-ink">Briefing Style / Tone</label>
          <select
            value={form.tone}
            onChange={(e) => setForm((prev) => ({...prev, tone: e.target.value as AiSettings['tone']}))}
            className="mt-1 w-full rounded-lg border border-zmc-line bg-zmc-surface px-3 py-2 text-sm"
          >
            <option value="executive">Executive Summary (Balanced)</option>
            <option value="concise">Concise Bullets</option>
            <option value="detailed">Detailed Operations Audit</option>
          </select>
        </div>
      </div>

      <div>
        <label className="block text-xs font-semibold text-zmc-ink">
          Custom Briefing Focus (Optional)
        </label>
        <textarea
          rows={3}
          maxLength={600}
          value={form.customInstructions || ''}
          onChange={(e) => setForm((prev) => ({...prev, customInstructions: e.target.value}))}
          placeholder="e.g. Prioritise Harare placement fee collections and expiring $20 employer access accounts."
          className="mt-1 w-full rounded-lg border border-zmc-line p-2.5 text-sm"
        />
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <button
          type="submit"
          disabled={saving}
          className="rounded-lg bg-zmc-orange px-5 py-2.5 text-sm font-semibold text-white hover:bg-zmc-orange-hover disabled:opacity-60 cursor-pointer"
        >
          {saving ? 'Saving...' : 'Save AI Controls'}
        </button>
        {msg && (
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-zmc-green">
            <CheckCircle2 className="h-4 w-4" />
            {msg}
          </span>
        )}
      </div>
    </form>
  );
}

/* -------------------------------------------------------------------------- */
/* All-Pages CMS                                                              */
/* -------------------------------------------------------------------------- */
export function AdminCmsSection() {
  const {firebaseUser, profile, cms, refreshSettings} = useAuth();
  const [form, setForm] = useState<CmsSettings>(cms);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState('');

  useEffect(() => {
    setForm(cms);
  }, [cms]);

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    if (!firebaseUser || !profile) return;
    setSaving(true);
    setMsg('');
    try {
      await setDoc(doc(db, 'settings', 'cms'), {
        heroEyebrow: form.heroEyebrow.trim().slice(0, 160),
        heroHeadline: form.heroHeadline.trim().slice(0, 160),
        heroSubheadline: form.heroSubheadline.trim().slice(0, 400),
        howItWorksSubtitle: (form.howItWorksSubtitle || '').trim().slice(0, 280),
        aboutHeading: form.aboutHeading.trim().slice(0, 180),
        aboutParagraph1: form.aboutParagraph1.trim().slice(0, 800),
        aboutParagraph2: form.aboutParagraph2.trim().slice(0, 800),
        contactAddress: form.contactAddress.trim().slice(0, 200),
        contactEmail: form.contactEmail.trim().slice(0, 200),
        contactHours: form.contactHours.trim().slice(0, 120),
        contactWhatsAppNote: (form.contactWhatsAppNote || '').trim().slice(0, 400),
        footerTagline: (form.footerTagline || '').trim().slice(0, 200),
        updatedBy: profile.email,
        updatedAt: serverTimestamp(),
      });
      await addDoc(collection(db, 'auditLogs'), {
        changedByUid: firebaseUser.uid,
        changedByEmail: profile.email,
        action: 'Updated All-Pages CMS content',
        settingKey: 'settings/cms',
        oldValue: 'previous copy',
        newValue: 'published live',
        createdAt: serverTimestamp(),
      });
      await refreshSettings();
      setMsg('Public page content published live.');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'settings/cms');
    } finally {
      setSaving(false);
    }
  };

  return (
    <form
      onSubmit={handleSave}
      className="rounded-xl border border-zmc-line bg-zmc-surface p-6 space-y-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="font-display text-2xl font-bold text-zmc-ink flex items-center gap-2">
            <FileText className="h-5 w-5 text-zmc-orange" />
            All-Pages CMS Editor
          </h2>
          <p className="text-sm text-zmc-ink-muted">
            Edit headlines, descriptions, About story, Contact details, and footer copy without touching code.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setForm({...DEFAULT_CMS_SETTINGS})}
          className="inline-flex items-center gap-1 rounded-lg border border-zmc-line px-3 py-1.5 text-xs font-semibold hover:bg-zmc-canvas cursor-pointer"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          Reset Copy
        </button>
      </div>

      <div className="space-y-4">
        <div className="text-xs font-bold uppercase tracking-wide text-zmc-green border-b border-zmc-line pb-1">
          Homepage Hero
        </div>
        <input
          required
          value={form.heroEyebrow}
          onChange={(e) => setForm((p) => ({...p, heroEyebrow: e.target.value}))}
          placeholder="Hero eyebrow"
          className="w-full rounded-lg border border-zmc-line px-3 py-2 text-sm"
        />
        <input
          required
          value={form.heroHeadline}
          onChange={(e) => setForm((p) => ({...p, heroHeadline: e.target.value}))}
          placeholder="Hero headline"
          className="w-full rounded-lg border border-zmc-line px-3 py-2 text-sm font-semibold"
        />
        <textarea
          required
          rows={2}
          value={form.heroSubheadline}
          onChange={(e) => setForm((p) => ({...p, heroSubheadline: e.target.value}))}
          placeholder="Hero subheadline"
          className="w-full rounded-lg border border-zmc-line p-2.5 text-sm"
        />

        <div className="text-xs font-bold uppercase tracking-wide text-zmc-green border-b border-zmc-line pb-1 pt-2">
          How It Works &amp; About Pages
        </div>
        <input
          value={form.howItWorksSubtitle || ''}
          onChange={(e) => setForm((p) => ({...p, howItWorksSubtitle: e.target.value}))}
          placeholder="How It Works intro subtitle"
          className="w-full rounded-lg border border-zmc-line px-3 py-2 text-sm"
        />
        <input
          required
          value={form.aboutHeading}
          onChange={(e) => setForm((p) => ({...p, aboutHeading: e.target.value}))}
          placeholder="About page heading"
          className="w-full rounded-lg border border-zmc-line px-3 py-2 text-sm font-semibold"
        />
        <textarea
          required
          rows={2}
          value={form.aboutParagraph1}
          onChange={(e) => setForm((p) => ({...p, aboutParagraph1: e.target.value}))}
          placeholder="About paragraph 1"
          className="w-full rounded-lg border border-zmc-line p-2.5 text-sm"
        />
        <textarea
          required
          rows={2}
          value={form.aboutParagraph2}
          onChange={(e) => setForm((p) => ({...p, aboutParagraph2: e.target.value}))}
          placeholder="About paragraph 2"
          className="w-full rounded-lg border border-zmc-line p-2.5 text-sm"
        />

        <div className="text-xs font-bold uppercase tracking-wide text-zmc-green border-b border-zmc-line pb-1 pt-2">
          Contact Page &amp; Footer
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <input
            required
            value={form.contactAddress}
            onChange={(e) => setForm((p) => ({...p, contactAddress: e.target.value}))}
            placeholder="Office address"
            className="rounded-lg border border-zmc-line px-3 py-2 text-sm"
          />
          <input
            required
            value={form.contactEmail}
            onChange={(e) => setForm((p) => ({...p, contactEmail: e.target.value}))}
            placeholder="Contact email"
            className="rounded-lg border border-zmc-line px-3 py-2 text-sm"
          />
          <input
            required
            value={form.contactHours}
            onChange={(e) => setForm((p) => ({...p, contactHours: e.target.value}))}
            placeholder="Office hours"
            className="rounded-lg border border-zmc-line px-3 py-2 text-sm"
          />
        </div>
        <textarea
          rows={2}
          value={form.contactWhatsAppNote || ''}
          onChange={(e) => setForm((p) => ({...p, contactWhatsAppNote: e.target.value}))}
          placeholder="WhatsApp desk note"
          className="w-full rounded-lg border border-zmc-line p-2.5 text-sm"
        />
        <input
          value={form.footerTagline || ''}
          onChange={(e) => setForm((p) => ({...p, footerTagline: e.target.value}))}
          placeholder="Footer tagline"
          className="w-full rounded-lg border border-zmc-line px-3 py-2 text-sm"
        />
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <button
          type="submit"
          disabled={saving}
          className="rounded-lg bg-zmc-orange px-5 py-2.5 text-sm font-semibold text-white hover:bg-zmc-orange-hover disabled:opacity-60 cursor-pointer"
        >
          {saving ? 'Publishing...' : 'Publish All-Pages Changes'}
        </button>
        {msg && (
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-zmc-green">
            <CheckCircle2 className="h-4 w-4" />
            {msg}
          </span>
        )}
      </div>
    </form>
  );
}
