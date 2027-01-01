import {useMemo, useState} from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AlertCircle,
  BarChart3,
  Download,
  RefreshCw,
  Sparkles,
} from 'lucide-react';
import {downloadCsv, formatMoney} from '../../lib/constants';
import {useAuth} from '../../context/AuthContext';
import type {
  AiSettings,
  Application,
  EmployeePublic,
  FollowUp,
  Job,
  Placement,
  Replacement,
  ServiceBooking,
  TransactionRecord,
  UserAccount,
} from '../../types/zmc';

interface AiBriefProps {
  aiSettings: AiSettings;
  metrics: Record<string, string | number>;
  onOpenAiControls?: () => void;
}

export function AdminAiBriefCard({aiSettings, metrics, onOpenAiControls}: AiBriefProps) {
  const [brief, setBrief] = useState('');
  const [generatedAt, setGeneratedAt] = useState('');
  const [usedModel, setUsedModel] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const canGenerate = aiSettings.enabled && aiSettings.briefEnabled;

  const generateBrief = async () => {
    if (!canGenerate) return;
    setLoading(true);
    setError('');
    try {
      const res = await fetch('/api/admin/ai-brief', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({
          metrics,
          model: aiSettings.model,
          tone: aiSettings.tone,
          customInstructions: aiSettings.customInstructions || '',
        }),
      });
      const data = (await res.json()) as {
        brief?: string;
        model?: string;
        generatedAt?: string;
        error?: string;
      };
      if (!res.ok || !data.brief) {
        setError(data.error || 'Could not generate executive brief right now.');
        return;
      }
      setBrief(data.brief);
      setUsedModel(data.model || aiSettings.model);
      setGeneratedAt(data.generatedAt || new Date().toISOString());
    } catch {
      setError('Network error while contacting the server AI endpoint.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="rounded-xl border border-zmc-line bg-zmc-surface p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-bold text-zmc-ink flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-zmc-orange" />
            Executive AI Brief
          </h2>
          <p className="text-xs text-zmc-ink-muted">
            On-demand operational summary computed strictly from aggregate live metrics (no PII sent).
          </p>
        </div>
        <div className="flex items-center gap-2">
          {onOpenAiControls && (
            <button
              type="button"
              onClick={onOpenAiControls}
              className="rounded-lg border border-zmc-line px-3 py-1.5 text-xs font-semibold text-zmc-ink-secondary hover:bg-zmc-canvas cursor-pointer"
            >
              AI Controls
            </button>
          )}
          <button
            type="button"
            disabled={!canGenerate || loading}
            onClick={() => void generateBrief()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-zmc-ink px-3.5 py-1.5 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-50 cursor-pointer"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            {loading ? 'Analyzing...' : brief ? 'Refresh Brief' : 'Generate AI Brief'}
          </button>
        </div>
      </div>

      {!canGenerate && (
        <p className="mt-3 text-xs text-zmc-ink-muted">
          Executive AI Brief is currently turned off in AI Controls.
        </p>
      )}

      {error && (
        <div className="mt-3 flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-700">
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {brief ? (
        <div className="mt-4 rounded-lg border border-zmc-line bg-zmc-canvas p-4 space-y-2">
          <div className="whitespace-pre-wrap text-sm text-zmc-ink leading-relaxed">{brief}</div>
          <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-zmc-line font-mono text-[11px] text-zmc-ink-muted">
            <span>Model: {usedModel}</span>
            <span>·</span>
            <span>Tone: {aiSettings.tone}</span>
            {generatedAt && (
              <>
                <span>·</span>
                <span>{generatedAt.slice(0, 16).replace('T', ' ')} UTC</span>
              </>
            )}
          </div>
        </div>
      ) : (
        canGenerate &&
        !error && (
          <p className="mt-3 text-xs text-zmc-ink-muted">
            Click <strong>Generate AI Brief</strong> to synthesize today’s revenue, placement
            pipeline, verification health, and overdue alerts.
          </p>
        )
      )}
    </div>
  );
}

interface StatsBoardProps {
  employees: EmployeePublic[];
  users: UserAccount[];
  jobs: Job[];
  applications: Application[];
  placements: Placement[];
  followUps: FollowUp[];
  replacements: Replacement[];
  transactions: TransactionRecord[];
  bookings: ServiceBooking[];
}

export function AdminStatsBoardSection({
  employees,
  users,
  jobs,
  applications,
  placements,
  followUps,
  replacements,
  transactions,
  bookings,
}: StatsBoardProps) {
  const {settings} = useAuth();

  const kpis = useMemo(() => {
    const verifiedEmp = employees.filter((e) => e.verificationStatus !== 'Unverified').length;
    const verificationRate =
      employees.length > 0 ? Math.round((verifiedEmp / employees.length) * 100) : 0;

    const filledJobs = jobs.filter((j) => j.status === 'Filled').length;
    const fillRate = jobs.length > 0 ? Math.round((filledJobs / jobs.length) * 100) : 0;

    const replacementRate =
      placements.length > 0 ? Math.round((replacements.length / placements.length) * 100) : 0;

    const paidPlacements = placements.filter((p) => p.status === 'Paid' || p.status === 'Completed').length;
    const settlementRate =
      placements.length > 0 ? Math.round((paidPlacements / placements.length) * 100) : 0;

    const employers = users.filter((u) => u.role === 'employer');
    const activeEmployerSubs = employers.filter((u) => u.employerSubStatus === 'active').length;
    const subConversion =
      employers.length > 0 ? Math.round((activeEmployerSubs / employers.length) * 100) : 0;

    const totalRevenue = transactions
      .filter((t) => t.status === 'paid' && t.category !== 'Refund')
      .reduce((s, t) => s + Number(t.amount || 0), 0);

    const avgPlacementValue =
      placements.length > 0
        ? placements.reduce((s, p) => s + Number(p.totalFee || 0), 0) / placements.length
        : 0;

    const pendingFollowUps = followUps.filter((f) => f.status === 'Pending').length;
    const completedBookings = bookings.filter((b) => b.status === 'Completed').length;

    return {
      verifiedEmp,
      verificationRate,
      fillRate,
      replacementRate,
      settlementRate,
      activeEmployerSubs,
      subConversion,
      totalRevenue,
      avgPlacementValue,
      pendingFollowUps,
      completedBookings,
    };
  }, [employees, jobs, placements, replacements, users, transactions, followUps, bookings]);

  const funnelData = useMemo(() => {
    const stages: {label: string; match: Application['status'][]}[] = [
      {label: 'Submitted', match: ['Submitted', 'Received']},
      {label: 'Review', match: ['Under review']},
      {label: 'Shortlisted', match: ['Shortlisted']},
      {label: 'Interview', match: ['Interview scheduled']},
      {label: 'Selected', match: ['Selected']},
      {label: 'Placed', match: ['Successfully placed']},
    ];
    return stages.map((s) => ({
      stage: s.label,
      count: applications.filter((a) => s.match.includes(a.status)).length,
    }));
  }, [applications]);

  const avgSalaryByCategory = useMemo(() => {
    const buckets: Record<string, {sum: number; count: number}> = {};
    for (const e of employees) {
      const sal = Number(e.preferredSalaryMin || 0);
      if (sal <= 0) continue;
      if (!buckets[e.category]) buckets[e.category] = {sum: 0, count: 0};
      buckets[e.category].sum += sal;
      buckets[e.category].count += 1;
    }
    return Object.entries(buckets)
      .map(([category, v]) => ({category, avgSalary: Math.round(v.sum / v.count)}))
      .sort((a, b) => b.avgSalary - a.avgSalary)
      .slice(0, 7);
  }, [employees]);

  const cityTable = useMemo(() => {
    const map: Record<string, {workers: number; verified: number; jobs: number; featured: number}> = {};
    for (const e of employees) {
      if (!map[e.city]) map[e.city] = {workers: 0, verified: 0, jobs: 0, featured: 0};
      map[e.city].workers += 1;
      if (e.verificationStatus !== 'Unverified') map[e.city].verified += 1;
      if (e.isFeatured) map[e.city].featured += 1;
    }
    for (const j of jobs) {
      if (!map[j.city]) map[j.city] = {workers: 0, verified: 0, jobs: 0, featured: 0};
      map[j.city].jobs += 1;
    }
    return Object.entries(map)
      .map(([city, stats]) => ({city, ...stats}))
      .sort((a, b) => b.workers + b.jobs - (a.workers + a.jobs));
  }, [employees, jobs]);

  const exportStatsCsv = () => {
    downloadCsv(
      `zmc-city-statistics-${new Date().toISOString().slice(0, 10)}.csv`,
      cityTable.map((r) => ({
        city: r.city,
        workers: r.workers,
        verifiedWorkers: r.verified,
        featuredWorkers: r.featured,
        jobs: r.jobs,
      })),
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl font-bold text-zmc-ink flex items-center gap-2">
            <BarChart3 className="h-5 w-5 text-zmc-orange" />
            Statistics Board
          </h2>
          <p className="text-sm text-zmc-ink-muted">
            Live conversion rates, hiring funnel health, salary benchmarks, and city demand ratios.
          </p>
        </div>
        <button
          type="button"
          onClick={exportStatsCsv}
          className="inline-flex items-center gap-1.5 rounded-lg border border-zmc-line bg-zmc-surface px-3.5 py-2 text-xs font-semibold text-zmc-ink hover:border-zmc-orange cursor-pointer"
        >
          <Download className="h-3.5 w-3.5" />
          Export City Stats CSV
        </button>
      </div>

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {[
          {label: 'Worker Verification Rate', value: `${kpis.verificationRate}%`, sub: `${kpis.verifiedEmp}/${employees.length} verified`, color: 'text-zmc-green'},
          {label: 'Employer Sub Conversion', value: `${kpis.subConversion}%`, sub: `${kpis.activeEmployerSubs} active subscribers`, color: 'text-zmc-ink'},
          {label: 'Job Fill Rate', value: `${kpis.fillRate}%`, sub: `${jobs.length} total vacancies`, color: 'text-zmc-green'},
          {label: 'Replacement Rate', value: `${kpis.replacementRate}%`, sub: `${replacements.length} cases / ${placements.length} hires`, color: kpis.replacementRate > 15 ? 'text-zmc-orange' : 'text-zmc-ink'},
          {label: 'Placement Fee Settlement', value: `${kpis.settlementRate}%`, sub: 'Paid or completed', color: 'text-zmc-green'},
          {label: 'Avg Placement Fee', value: formatMoney(kpis.avgPlacementValue, settings.currency), sub: 'Per confirmed hire', color: 'text-zmc-ink'},
          {label: 'Pending Follow-Ups', value: kpis.pendingFollowUps, sub: `${followUps.length} total logs`, color: 'text-zmc-orange'},
          {label: 'Completed Home Services', value: kpis.completedBookings, sub: `${bookings.length} total requests`, color: 'text-zmc-ink'},
        ].map((card) => (
          <div key={card.label} className="rounded-xl border border-zmc-line bg-zmc-surface p-4">
            <div className="text-xs text-zmc-ink-muted">{card.label}</div>
            <div className={`mt-1 font-mono text-2xl font-bold tabular-nums ${card.color}`}>
              {card.value}
            </div>
            <div className="mt-1 text-[11px] text-zmc-ink-muted">{card.sub}</div>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <div className="rounded-xl border border-zmc-line bg-zmc-surface p-5">
          <h3 className="font-display text-base font-bold text-zmc-ink">
            Application Hiring Funnel
          </h3>
          {applications.length === 0 ? (
            <p className="mt-4 text-sm text-zmc-ink-muted">No applications submitted yet.</p>
          ) : (
            <div className="mt-4 h-56 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={funnelData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                  <XAxis dataKey="stage" tick={{fontSize: 11}} />
                  <YAxis allowDecimals={false} tick={{fontSize: 11}} />
                  <Tooltip />
                  <Bar dataKey="count" fill="#ea580c" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="rounded-xl border border-zmc-line bg-zmc-surface p-5">
          <h3 className="font-display text-base font-bold text-zmc-ink">
            Avg Expected Salary by Category ({settings.currency})
          </h3>
          {avgSalaryByCategory.length === 0 ? (
            <p className="mt-4 text-sm text-zmc-ink-muted">
              Salary benchmarks appear once candidates record salary expectations.
            </p>
          ) : (
            <div className="mt-4 h-56 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={avgSalaryByCategory}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                  <XAxis dataKey="category" tick={{fontSize: 11}} />
                  <YAxis tick={{fontSize: 11}} />
                  <Tooltip />
                  <Bar dataKey="avgSalary" fill="#15803d" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>

      <div className="overflow-x-auto rounded-xl border border-zmc-line bg-zmc-surface">
        <div className="border-b border-zmc-line px-5 py-3 font-display text-base font-bold text-zmc-ink">
          Supply vs Demand by City
        </div>
        <table className="w-full text-left text-sm">
          <thead className="border-b border-zmc-line bg-zmc-canvas text-xs text-zmc-ink-muted">
            <tr>
              <th className="px-4 py-3">City</th>
              <th className="px-4 py-3 text-right">Workers</th>
              <th className="px-4 py-3 text-right">Verified</th>
              <th className="px-4 py-3 text-right">Featured</th>
              <th className="px-4 py-3 text-right">Open / Total Jobs</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zmc-line">
            {cityTable.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-4 py-6 text-center text-sm text-zmc-ink-muted">
                  No city records available yet.
                </td>
              </tr>
            ) : (
              cityTable.map((row) => (
                <tr key={row.city}>
                  <td className="px-4 py-3 font-semibold text-zmc-ink">{row.city}</td>
                  <td className="px-4 py-3 text-right font-mono tabular-nums">{row.workers}</td>
                  <td className="px-4 py-3 text-right font-mono text-zmc-green tabular-nums">
                    {row.verified}
                  </td>
                  <td className="px-4 py-3 text-right font-mono text-zmc-orange tabular-nums">
                    {row.featured}
                  </td>
                  <td className="px-4 py-3 text-right font-mono tabular-nums">{row.jobs}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
