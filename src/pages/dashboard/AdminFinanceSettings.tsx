import {useEffect, useMemo, useState, type FormEvent} from 'react';
import {
  CheckCircle2,
  Download,
  KeyRound,
  Printer,
  RefreshCw,
  RotateCcw,
  Settings,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import {
  addDoc,
  collection,
  doc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
} from 'firebase/firestore';
import {db, formatCode, handleFirestoreError, OperationType} from '../../lib/firebase';
import {useAuth} from '../../context/AuthContext';
import {
  downloadCsv,
  formatDateValue,
  formatMoney,
  ZMC_CONTACT,
  ZMC_IMAGES,
} from '../../lib/constants';
import type {
  AuditLog,
  GatewayStatus,
  SystemSettings,
  TransactionRecord,
} from '../../types/zmc';

export function PrintableReceiptModal({
  tx,
  onClose,
}: {
  tx: TransactionRecord | null;
  onClose: () => void;
}) {
  if (!tx) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 print:static print:bg-white print:p-0">
      <div className="w-full max-w-md rounded-xl border border-zmc-line bg-white p-6 text-zmc-ink shadow-2xl print:max-w-none print:border-0 print:shadow-none">
        <div className="flex items-start justify-between border-b border-zmc-line pb-4">
          <div className="flex items-center gap-3">
            <img
              src={ZMC_IMAGES.logo}
              alt="Zimbabwe Maids Centre"
              className="h-12 w-12 rounded-full border border-zmc-line object-contain bg-white"
            />
            <div>
              <div className="font-display text-base font-bold leading-tight">
                Zimbabwe Maids Centre
              </div>
              <div className="text-[11px] text-zmc-ink-muted">
                Official Payment Receipt
              </div>
              <div className="text-[11px] text-zmc-ink-muted">
                {ZMC_CONTACT.phoneLocal} · {ZMC_CONTACT.whatsappSecondaryLocal}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close receipt"
            className="rounded p-1 text-zmc-ink-muted hover:bg-zmc-canvas print:hidden cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 space-y-2.5 text-sm">
          <div className="flex justify-between">
            <span className="text-zmc-ink-muted">Receipt No.</span>
            <span className="font-mono font-bold">{tx.receiptNumber || tx.txCode}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-zmc-ink-muted">Transaction ID</span>
            <span className="font-mono text-xs">{tx.txCode}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-zmc-ink-muted">Date</span>
            <span className="font-mono text-xs">{formatDateValue(tx.createdAt)}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-zmc-ink-muted">Received From</span>
            <span className="font-semibold text-right">{tx.customerName}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-zmc-ink-muted">Category</span>
            <span className="text-right">{tx.category}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-zmc-ink-muted">Payment Method</span>
            <span className="text-right">{tx.gateway}</span>
          </div>
          {tx.reference && (
            <div className="flex justify-between">
              <span className="text-zmc-ink-muted">Reference</span>
              <span className="font-mono text-xs text-right">{tx.reference}</span>
            </div>
          )}
          <div className="flex justify-between">
            <span className="text-zmc-ink-muted">Status</span>
            <span
              className={`font-semibold capitalize ${
                tx.status === 'paid'
                  ? 'text-zmc-green'
                  : tx.status === 'refunded'
                    ? 'text-red-600'
                    : 'text-zmc-orange'
              }`}
            >
              {tx.status}
            </span>
          </div>
          {tx.notes && (
            <div className="border-t border-zmc-line pt-2 text-xs text-zmc-ink-secondary">
              <span className="font-semibold text-zmc-ink">Note:</span> {tx.notes}
            </div>
          )}

          <div className="mt-3 flex items-center justify-between border-t border-b border-zmc-line py-3">
            <span className="font-display font-bold">Total Amount</span>
            <span className="font-mono text-xl font-bold text-zmc-green tabular-nums">
              {formatMoney(tx.amount, tx.currency)}
            </span>
          </div>
        </div>

        <p className="mt-4 text-center text-[11px] text-zmc-ink-muted">
          Thank you for trusting Zimbabwe Maids Centre — Your #1 Online Placement Agency.
          {tx.recordedBy ? ` Recorded by ${tx.recordedBy}.` : ''}
        </p>

        <div className="mt-5 flex justify-end gap-2 print:hidden">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-zmc-line px-4 py-2 text-xs font-semibold hover:bg-zmc-canvas cursor-pointer"
          >
            Close
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-zmc-ink px-4 py-2 text-xs font-semibold text-white hover:opacity-90 cursor-pointer"
          >
            <Printer className="h-3.5 w-3.5" />
            Print Receipt
          </button>
        </div>
      </div>
    </div>
  );
}

interface FinanceProps {
  transactions: TransactionRecord[];
  outstandingPlacementFees: number;
  onReload: () => Promise<void>;
}

interface PaynowAdminStatus {
  configured: boolean;
  source: 'env' | 'admin' | 'none';
  envOverride: boolean;
  integrationId: string;
  hasIntegrationKey: boolean;
  integrationKeyMask: string;
  returnUrl: string;
  resultUrl: string;
  updatedBy: string;
  updatedAt: string;
}

export function AdminPaynowConfigCard({onChanged}: {onChanged?: () => void}) {
  const {firebaseUser, profile, isSuperAdmin} = useAuth();
  const [status, setStatus] = useState<PaynowAdminStatus | null>(null);
  const [integrationId, setIntegrationId] = useState('');
  const [integrationKey, setIntegrationKey] = useState('');
  const [returnUrl, setReturnUrl] = useState('');
  const [resultUrl, setResultUrl] = useState('');
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const loadConfig = async () => {
    if (!firebaseUser || !isSuperAdmin) return;
    setLoading(true);
    setError('');
    try {
      const token = await firebaseUser.getIdToken();
      const resp = await fetch('/api/admin/paynow-config', {
        headers: {Authorization: `Bearer ${token}`},
      });
      const data = (await resp.json()) as PaynowAdminStatus & {error?: string};
      if (!resp.ok) {
        setError(data.error || 'Could not load Paynow settings.');
        return;
      }
      setStatus(data);
      setIntegrationId(data.integrationId || '');
      setReturnUrl(data.returnUrl || '');
      setResultUrl(data.resultUrl || '');
      setIntegrationKey('');
    } catch {
      setError('Unable to reach server to check Paynow settings.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadConfig();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [firebaseUser?.uid, isSuperAdmin]);

  if (!isSuperAdmin) return null;

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    if (!firebaseUser || !profile) return;
    setSaving(true);
    setError('');
    setMessage('');
    try {
      const token = await firebaseUser.getIdToken();
      const resp = await fetch('/api/admin/paynow-config', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          integrationId: integrationId.trim(),
          integrationKey: integrationKey.trim(),
          returnUrl: returnUrl.trim(),
          resultUrl: resultUrl.trim(),
        }),
      });
      const data = (await resp.json()) as PaynowAdminStatus & {error?: string; message?: string};
      if (!resp.ok) {
        setError(data.error || 'Failed to save Paynow credentials.');
        return;
      }
      setStatus(data);
      setIntegrationKey('');
      setMessage(data.message || 'Paynow live checkout credentials saved.');
      await addDoc(collection(db, 'auditLogs'), {
        changedByUid: firebaseUser.uid,
        changedByEmail: profile.email,
        action: 'Updated Paynow merchant configuration',
        settingKey: 'paynow_config',
        oldValue: 'redacted',
        newValue: `ID ${data.integrationId} (${data.integrationKeyMask || 'updated'})`,
        createdAt: serverTimestamp(),
      }).catch(() => {});
      onChanged?.();
    } catch {
      setError('Network error while saving Paynow credentials.');
    } finally {
      setSaving(false);
    }
  };

  const handleClear = async () => {
    if (!firebaseUser || !profile) return;
    setSaving(true);
    setError('');
    setMessage('');
    try {
      const token = await firebaseUser.getIdToken();
      const resp = await fetch('/api/admin/paynow-config', {
        method: 'DELETE',
        headers: {Authorization: `Bearer ${token}`},
      });
      const data = (await resp.json()) as PaynowAdminStatus & {error?: string; message?: string};
      if (!resp.ok) {
        setError(data.error || 'Failed to clear Paynow credentials.');
        return;
      }
      setStatus(data);
      setIntegrationId(data.integrationId || '');
      setIntegrationKey('');
      setReturnUrl(data.returnUrl || '');
      setResultUrl(data.resultUrl || '');
      setMessage(data.message || 'Admin-saved Paynow credentials cleared.');
      await addDoc(collection(db, 'auditLogs'), {
        changedByUid: firebaseUser.uid,
        changedByEmail: profile.email,
        action: 'Cleared admin-saved Paynow credentials',
        settingKey: 'paynow_config',
        oldValue: 'configured',
        newValue: 'cleared',
        createdAt: serverTimestamp(),
      }).catch(() => {});
      onChanged?.();
    } catch {
      setError('Network error while clearing Paynow credentials.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="rounded-xl border border-zmc-line bg-zmc-surface p-5 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="font-display text-base font-bold text-zmc-ink flex items-center gap-2">
            <KeyRound className="h-4 w-4 text-zmc-orange" />
            Paynow Live Checkout Credentials (Super Admin Only)
          </h3>
          <p className="mt-0.5 text-xs text-zmc-ink-muted">
            Set your <code className="font-mono">PAYNOW_INTEGRATION_ID</code> and{' '}
            <code className="font-mono">PAYNOW_INTEGRATION_KEY</code> directly here to enable live
            Paynow checkout. Keys are stored in a Super Admin-only record and never sent back in
            plain text.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <span
            className={`text-xs font-semibold ${
              status?.configured ? 'text-zmc-green' : 'text-zmc-orange'
            }`}
          >
            {loading
              ? 'Checking...'
              : status?.source === 'env'
                ? 'Active (Server Secret)'
                : status?.source === 'admin'
                  ? 'Active (Admin Saved)'
                  : 'Not Configured'}
          </span>
          <button
            type="button"
            onClick={() => void loadConfig()}
            disabled={loading}
            className="inline-flex items-center gap-1 rounded-md border border-zmc-line px-2 py-1 text-[11px] font-semibold text-zmc-ink-secondary hover:bg-zmc-canvas cursor-pointer"
          >
            <RefreshCw className={`h-3 w-3 ${loading ? 'animate-spin' : ''}`} />
            Sync
          </button>
        </div>
      </div>

      {status?.envOverride && (
        <div className="rounded-lg border border-zmc-green/30 bg-zmc-green-soft px-3 py-2 text-xs text-zmc-green">
          Server environment secrets are currently set and take priority over admin-saved values.
        </div>
      )}

      <form onSubmit={handleSave} className="space-y-3">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label className="block text-xs font-medium text-zmc-ink-secondary">
              PAYNOW_INTEGRATION_ID
            </label>
            <input
              type="text"
              required
              autoComplete="off"
              value={integrationId}
              onChange={(e) => setIntegrationId(e.target.value)}
              placeholder="e.g. 12345"
              className="mt-1 w-full rounded-lg border border-zmc-line bg-zmc-surface px-3 py-2 font-mono text-sm text-zmc-ink"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-zmc-ink-secondary">
              PAYNOW_INTEGRATION_KEY{' '}
              {status?.hasIntegrationKey && (
                <span className="font-mono text-[11px] text-zmc-green">
                  (Saved: {status.integrationKeyMask})
                </span>
              )}
            </label>
            <input
              type="password"
              autoComplete="new-password"
              required={!status?.hasIntegrationKey}
              value={integrationKey}
              onChange={(e) => setIntegrationKey(e.target.value)}
              placeholder={
                status?.hasIntegrationKey
                  ? 'Leave blank to keep existing key'
                  : 'Enter Paynow Integration Key'
              }
              className="mt-1 w-full rounded-lg border border-zmc-line bg-zmc-surface px-3 py-2 font-mono text-sm text-zmc-ink"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-zmc-ink-secondary">
              Return URL (optional)
            </label>
            <input
              type="url"
              value={returnUrl}
              onChange={(e) => setReturnUrl(e.target.value)}
              placeholder="Defaults to site home URL"
              className="mt-1 w-full rounded-lg border border-zmc-line bg-zmc-surface px-3 py-2 font-mono text-xs text-zmc-ink"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-zmc-ink-secondary">
              Result / Webhook URL (optional)
            </label>
            <input
              type="url"
              value={resultUrl}
              onChange={(e) => setResultUrl(e.target.value)}
              placeholder="Defaults to /api/payments/paynow/webhook"
              className="mt-1 w-full rounded-lg border border-zmc-line bg-zmc-surface px-3 py-2 font-mono text-xs text-zmc-ink"
            />
          </div>
        </div>

        {error && <p className="text-xs font-medium text-red-600">{error}</p>}
        {message && (
          <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-zmc-green">
            <CheckCircle2 className="h-3.5 w-3.5" />
            {message}
          </p>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-zmc-orange px-4 py-2 text-xs font-semibold text-white hover:bg-zmc-orange-hover disabled:opacity-60 cursor-pointer"
            >
              {saving ? 'Saving...' : 'Save & Activate Paynow'}
            </button>
            {status?.source === 'admin' && (
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleClear()}
                className="inline-flex items-center gap-1 rounded-lg border border-red-200 px-3 py-2 text-xs font-semibold text-red-600 hover:bg-red-50 disabled:opacity-60 cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Clear Saved Keys
              </button>
            )}
          </div>
          {status?.updatedBy && (
            <span className="text-[11px] text-zmc-ink-muted">
              Last updated by {status.updatedBy}
              {status.updatedAt ? ` · ${status.updatedAt.slice(0, 10)}` : ''}
            </span>
          )}
        </div>
      </form>

      <p className="text-[11px] text-zmc-ink-muted leading-relaxed">
        Tip: When saved here, live checkout activates immediately on the running server and
        re-syncs automatically whenever a Super Admin opens the Admin Console. For zero-restart
        persistence across cold server restarts, you may also set the same keys in hosting
        environment secrets.
      </p>
    </div>
  );
}

export function AdminFinanceSection({
  transactions,
  outstandingPlacementFees,
  onReload,
}: FinanceProps) {
  const {firebaseUser, profile, settings} = useAuth();
  const [gateways, setGateways] = useState<GatewayStatus[]>([]);
  const [busyId, setBusyId] = useState('');
  const [receiptTx, setReceiptTx] = useState<TransactionRecord | null>(null);

  const loadGateways = () => {
    fetch('/api/payments/gateways')
      .then((r) => r.json())
      .then((d) => setGateways(d.gateways || []))
      .catch(() => setGateways([]));
  };

  useEffect(() => {
    loadGateways();
  }, []);

  const stats = useMemo(() => {
    const paid = transactions.filter((t) => t.status === 'paid' && t.category !== 'Refund');
    const refunds = transactions.filter((t) => t.status === 'refunded' || t.category === 'Refund');
    const pending = transactions.filter((t) => t.status === 'pending');

    const sum = (arr: TransactionRecord[]) => arr.reduce((acc, t) => acc + (Number(t.amount) || 0), 0);
    return {
      totalRevenue: sum(paid),
      placementIncome: sum(paid.filter((t) => t.category === 'Placement fee')),
      employerSubIncome: sum(paid.filter((t) => t.category === 'Employer subscription')),
      employeeSubIncome: sum(paid.filter((t) => t.category === 'Employee subscription')),
      pendingAmount: sum(pending),
      refundAmount: sum(refunds),
      pendingCount: pending.length,
    };
  }, [transactions]);

  const handleVerifyAndApprove = async (tx: TransactionRecord) => {
    if (!firebaseUser || !profile) return;
    setBusyId(tx.id);
    try {
      const receiptNumber = formatCode('RCP');
      await updateDoc(doc(db, 'transactions', tx.id), {
        status: 'paid',
        receiptNumber,
        recordedBy: profile.email,
        updatedAt: serverTimestamp(),
      });

      const expiry = Timestamp.fromDate(
        new Date(Date.now() + (settings.subscriptionDays || 30) * 86400000),
      );
      if (tx.category === 'Employer subscription') {
        await updateDoc(doc(db, 'users', tx.ownerUid), {
          employerSubStatus: 'active',
          employerSubExpiresAt: expiry,
          updatedAt: serverTimestamp(),
        });
      } else if (tx.category === 'Employee subscription') {
        await updateDoc(doc(db, 'users', tx.ownerUid), {
          employeeFeaturedStatus: 'active',
          employeeFeaturedExpiresAt: expiry,
          updatedAt: serverTimestamp(),
        });
        await updateDoc(doc(db, 'employees', tx.ownerUid), {
          isFeatured: true,
          updatedAt: serverTimestamp(),
        }).catch(() => {});
      } else if (
        tx.category === 'Home services booking' &&
        (tx.relatedEntityId === 'home_services_day' || tx.relatedEntityId === 'home_services_month')
      ) {
        const passDays = tx.relatedEntityId === 'home_services_day' ? 1 : 30;
        const passExpiry = Timestamp.fromDate(new Date(Date.now() + passDays * 86400000));
        await updateDoc(doc(db, 'users', tx.ownerUid), {
          serviceContactSubStatus: 'active',
          serviceContactSubExpiresAt: passExpiry,
          updatedAt: serverTimestamp(),
        });
      }

      await addDoc(collection(db, 'auditLogs'), {
        changedByUid: firebaseUser.uid,
        changedByEmail: profile.email,
        action: 'Verified payment & activated service',
        settingKey: tx.txCode,
        oldValue: 'pending',
        newValue: `paid (${receiptNumber})`,
        createdAt: serverTimestamp(),
      });

      await onReload();
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `transactions/${tx.id}`);
    } finally {
      setBusyId('');
    }
  };

  const handleIssueRefund = async (tx: TransactionRecord) => {
    if (!firebaseUser || !profile) return;
    setBusyId(tx.id);
    try {
      await updateDoc(doc(db, 'transactions', tx.id), {
        status: 'refunded',
        recordedBy: profile.email,
        notes: `${tx.notes ? `${tx.notes} | ` : ''}Refunded by ${profile.email}`,
        updatedAt: serverTimestamp(),
      });
      await addDoc(collection(db, 'auditLogs'), {
        changedByUid: firebaseUser.uid,
        changedByEmail: profile.email,
        action: 'Issued transaction refund',
        settingKey: tx.txCode,
        oldValue: `paid (${formatMoney(tx.amount, tx.currency)})`,
        newValue: 'refunded',
        createdAt: serverTimestamp(),
      });
      await onReload();
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `transactions/${tx.id}`);
    } finally {
      setBusyId('');
    }
  };

  const handleExportCsv = () => {
    downloadCsv(
      `zmc-financial-ledger-${new Date().toISOString().slice(0, 10)}.csv`,
      transactions.map((t) => ({
        txCode: t.txCode,
        date: formatDateValue(t.createdAt),
        customer: t.customerName,
        customerId: t.customerId || '',
        category: t.category,
        amount: t.amount,
        currency: t.currency,
        gateway: t.gateway,
        reference: t.reference || '',
        status: t.status,
        receiptNumber: t.receiptNumber || '',
      })),
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl font-bold text-zmc-ink">Finance &amp; Ledger</h2>
          <p className="text-sm text-zmc-ink-muted">
            Calculated live from recorded Firestore transactions. Issue receipts or refunds directly.
          </p>
        </div>
        <button
          type="button"
          onClick={handleExportCsv}
          className="inline-flex items-center gap-2 rounded-lg border border-zmc-line bg-zmc-surface px-4 py-2 text-sm font-semibold text-zmc-ink hover:border-zmc-orange cursor-pointer"
        >
          <Download className="h-4 w-4" />
          Export CSV
        </button>
      </div>

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="rounded-xl border border-zmc-line bg-zmc-surface p-4">
          <div className="text-xs text-zmc-ink-muted">Total Paid Revenue</div>
          <div className="mt-1 font-mono text-2xl font-bold text-zmc-green tabular-nums">
            {formatMoney(stats.totalRevenue, settings.currency)}
          </div>
        </div>
        <div className="rounded-xl border border-zmc-line bg-zmc-surface p-4">
          <div className="text-xs text-zmc-ink-muted">Outstanding Placement Fees</div>
          <div className="mt-1 font-mono text-2xl font-bold text-zmc-orange tabular-nums">
            {formatMoney(outstandingPlacementFees, settings.currency)}
          </div>
        </div>
        <div className="rounded-xl border border-zmc-line bg-zmc-surface p-4">
          <div className="text-xs text-zmc-ink-muted">Pending Verification ({stats.pendingCount})</div>
          <div className="mt-1 font-mono text-2xl font-bold text-zmc-ink tabular-nums">
            {formatMoney(stats.pendingAmount, settings.currency)}
          </div>
        </div>
        <div className="rounded-xl border border-zmc-line bg-zmc-surface p-4">
          <div className="text-xs text-zmc-ink-muted">Refunds Recorded</div>
          <div className="mt-1 font-mono text-2xl font-bold text-red-600 tabular-nums">
            {formatMoney(stats.refundAmount, settings.currency)}
          </div>
        </div>
      </div>

      {/* Payment Gateway Server Readiness */}
      <div className="rounded-xl border border-zmc-line bg-zmc-surface p-5">
        <h3 className="font-display text-base font-bold text-zmc-ink">
          Payment Gateway Readiness (Server Env Check)
        </h3>
        <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {gateways.map((g) => (
            <div key={g.id} className="rounded-lg border border-zmc-line bg-zmc-canvas p-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-zmc-ink">{g.name}</span>
                <span
                  className={`text-[11px] font-semibold ${
                    g.configured ? 'text-zmc-green' : 'text-zmc-orange'
                  }`}
                >
                  {g.configured ? 'Configured' : 'Awaiting keys'}
                </span>
              </div>
              <p className="mt-1 text-[11px] text-zmc-ink-muted leading-snug">{g.note}</p>
            </div>
          ))}
        </div>
      </div>

      {/* Super Admin Paynow Live Checkout Configuration */}
      <AdminPaynowConfigCard onChanged={loadGateways} />

      {/* Transaction Table */}
      <div className="overflow-x-auto rounded-xl border border-zmc-line bg-zmc-surface">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-zmc-line bg-zmc-canvas text-xs text-zmc-ink-muted">
            <tr>
              <th className="px-4 py-3">TX ID</th>
              <th className="px-4 py-3">Date</th>
              <th className="px-4 py-3">Customer</th>
              <th className="px-4 py-3">Category</th>
              <th className="px-4 py-3">Gateway / Ref</th>
              <th className="px-4 py-3 text-right">Amount</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zmc-line">
            {transactions.length === 0 ? (
              <tr>
                <td colSpan={8} className="px-4 py-8 text-center text-sm text-zmc-ink-muted">
                  No financial transactions recorded yet.
                </td>
              </tr>
            ) : (
              transactions.map((t) => (
                <tr key={t.id} className="hover:bg-zmc-canvas/60">
                  <td className="px-4 py-3 font-mono text-xs">{t.txCode}</td>
                  <td className="px-4 py-3 font-mono text-xs text-zmc-ink-muted">
                    {formatDateValue(t.createdAt)}
                  </td>
                  <td className="px-4 py-3 font-medium text-zmc-ink">{t.customerName}</td>
                  <td className="px-4 py-3 text-xs">{t.category}</td>
                  <td className="px-4 py-3 text-xs">
                    <div>{t.gateway}</div>
                    <div className="font-mono text-zmc-ink-muted">{t.reference || '—'}</div>
                  </td>
                  <td className="px-4 py-3 text-right font-mono font-semibold tabular-nums">
                    {formatMoney(t.amount, t.currency)}
                  </td>
                  <td className="px-4 py-3 text-xs font-semibold capitalize">
                    <span
                      className={
                        t.status === 'paid'
                          ? 'text-zmc-green'
                          : t.status === 'pending'
                            ? 'text-zmc-orange'
                            : 'text-red-600'
                      }
                    >
                      {t.status}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <div className="flex items-center justify-end gap-1.5">
                      {t.status === 'pending' && (
                        <button
                          type="button"
                          disabled={busyId === t.id}
                          onClick={() => void handleVerifyAndApprove(t)}
                          className="rounded-md bg-zmc-green px-2.5 py-1 text-xs font-semibold text-white hover:bg-zmc-green-hover disabled:opacity-60 cursor-pointer"
                        >
                          {busyId === t.id ? 'Verifying...' : 'Verify & Pay'}
                        </button>
                      )}
                      {(t.status === 'paid' || t.status === 'refunded') && (
                        <button
                          type="button"
                          onClick={() => setReceiptTx(t)}
                          className="inline-flex items-center gap-1 rounded-md border border-zmc-line px-2 py-1 text-xs font-semibold text-zmc-ink hover:border-zmc-orange cursor-pointer"
                        >
                          <Printer className="h-3 w-3" />
                          Receipt
                        </button>
                      )}
                      {t.status === 'paid' && (
                        <button
                          type="button"
                          disabled={busyId === t.id}
                          onClick={() => void handleIssueRefund(t)}
                          className="inline-flex items-center gap-1 rounded-md border border-red-200 px-2 py-1 text-xs font-semibold text-red-600 hover:bg-red-50 disabled:opacity-60 cursor-pointer"
                        >
                          <RotateCcw className="h-3 w-3" />
                          Refund
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <PrintableReceiptModal tx={receiptTx} onClose={() => setReceiptTx(null)} />
    </div>
  );
}

export function AdminSettingsSection() {
  const {firebaseUser, profile, settings, refreshSettings} = useAuth();
  const [form, setForm] = useState<SystemSettings>(settings);
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState('');

  useEffect(() => {
    setForm(settings);
  }, [settings]);

  const loadLogs = async () => {
    try {
      const snap = await getDocs(query(collection(db, 'auditLogs'), limit(30)));
      setLogs(snap.docs.map((d) => ({id: d.id, ...d.data()}) as AuditLog));
    } catch {
      setLogs([]);
    }
  };

  useEffect(() => {
    void loadLogs();
  }, []);

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    if (!firebaseUser || !profile) return;
    setSaving(true);
    setSavedMsg('');
    try {
      await setDoc(doc(db, 'settings', 'pricing'), {
        employeeSubPrice: Number(form.employeeSubPrice),
        employerSubPrice: Number(form.employerSubPrice),
        placementFeePercent: Number(form.placementFeePercent),
        employeePlacementFeePercent: Number(form.employeePlacementFeePercent ?? 26),
        jobApplicationFee: Number(form.jobApplicationFee),
        applicationPackagePrice: Number(form.applicationPackagePrice),
        applicationPackageCount: Math.round(Number(form.applicationPackageCount)),
        homeServiceCommissionPercent: Number(form.homeServiceCommissionPercent),
        homeServiceMinJobFee: Number(form.homeServiceMinJobFee ?? 10),
        homeServiceDayPassPrice: Number(form.homeServiceDayPassPrice ?? 5),
        homeServiceMonthPassPrice: Number(form.homeServiceMonthPassPrice ?? 20),
        jobAdFee: Number(form.jobAdFee),
        subscriptionDays: Math.round(Number(form.subscriptionDays)),
        guaranteePeriodDays: Math.round(Number(form.guaranteePeriodDays)),
        currency: form.currency || 'USD',
        updatedBy: profile.email,
        updatedAt: serverTimestamp(),
      });

      const changedKeys = (
        [
          'employeeSubPrice',
          'employerSubPrice',
          'placementFeePercent',
          'employeePlacementFeePercent',
          'jobApplicationFee',
          'homeServiceCommissionPercent',
          'homeServiceMinJobFee',
          'homeServiceDayPassPrice',
          'homeServiceMonthPassPrice',
          'subscriptionDays',
          'guaranteePeriodDays',
        ] as const
      ).filter((k) => Number(settings[k]) !== Number(form[k]));

      for (const key of changedKeys) {
        await addDoc(collection(db, 'auditLogs'), {
          changedByUid: firebaseUser.uid,
          changedByEmail: profile.email,
          action: 'Updated pricing setting',
          settingKey: key,
          oldValue: String(settings[key]),
          newValue: String(form[key]),
          createdAt: serverTimestamp(),
        });
      }

      await refreshSettings();
      await loadLogs();
      setSavedMsg('Pricing and policies saved with audit history.');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'settings/pricing');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-8">
      <form
        onSubmit={handleSave}
        className="rounded-xl border border-zmc-line bg-zmc-surface p-6 space-y-5"
      >
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-2xl font-bold text-zmc-ink flex items-center gap-2">
              <Settings className="h-5 w-5 text-zmc-orange" />
              Central Pricing &amp; Policy Control
            </h2>
            <p className="text-sm text-zmc-ink-muted">
              Changes apply immediately to new transactions and placements across the site.
            </p>
          </div>
          {savedMsg && (
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-zmc-green">
              <CheckCircle2 className="h-4 w-4" />
              {savedMsg}
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[
            {key: 'employerSubPrice', label: 'Employer Profile View Fee ($ — deducted from 30%)', step: '0.5'},
            {key: 'placementFeePercent', label: 'Employer Placement Fee (%)', step: '1'},
            {key: 'employeePlacementFeePercent', label: 'Employee Placement Fee (% of 1st salary)', step: '1'},
            {key: 'employeeSubPrice', label: 'Employee Admin Fee ($ — non-refundable)', step: '0.5'},
            {key: 'jobApplicationFee', label: 'Single Job Application ($)', step: '0.5'},
            {key: 'applicationPackagePrice', label: 'Application Pack Price ($)', step: '0.5'},
            {key: 'applicationPackageCount', label: 'Apps Included in Pack', step: '1'},
            {key: 'homeServiceCommissionPercent', label: 'Home Services Commission (% of invoice)', step: '1'},
            {key: 'homeServiceMinJobFee', label: 'Home Services Min Fee per Job ($)', step: '0.5'},
            {key: 'homeServiceDayPassPrice', label: 'Home Services Client Pass — 1 Day ($)', step: '0.5'},
            {key: 'homeServiceMonthPassPrice', label: 'Home Services Client Pass — 1 Month ($)', step: '0.5'},
            {key: 'jobAdFee', label: 'Job Advertisement Fee ($)', step: '0.5'},
            {key: 'subscriptionDays', label: 'Access Validity (Days)', step: '1'},
            {key: 'guaranteePeriodDays', label: 'Replacement Guarantee (Days)', step: '1'},
          ].map((field) => (
            <div key={field.key}>
              <label className="block text-xs font-medium text-zmc-ink-secondary">
                {field.label}
              </label>
              <input
                type="number"
                step={field.step}
                min={0}
                value={form[field.key as keyof SystemSettings] as number}
                onChange={(e) =>
                  setForm((prev) => ({
                    ...prev,
                    [field.key]: Number(e.target.value),
                  }))
                }
                className="mt-1 w-full rounded-lg border border-zmc-line px-3 py-2 font-mono text-sm tabular-nums"
              />
            </div>
          ))}
        </div>

        <button
          type="submit"
          disabled={saving}
          className="rounded-lg bg-zmc-orange px-5 py-2.5 text-sm font-semibold text-white hover:bg-zmc-orange-hover disabled:opacity-60 cursor-pointer"
        >
          {saving ? 'Saving...' : 'Save Pricing & Record Audit Log'}
        </button>
      </form>

      {/* Immutable Audit Trail */}
      <div className="rounded-xl border border-zmc-line bg-zmc-surface p-6">
        <div className="flex items-center justify-between">
          <h3 className="font-display text-lg font-bold text-zmc-ink flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-zmc-green" />
            Immutable Audit History
          </h3>
          <button
            type="button"
            onClick={() => void loadLogs()}
            className="inline-flex items-center gap-1 text-xs font-medium text-zmc-ink-muted hover:text-zmc-ink cursor-pointer"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Refresh
          </button>
        </div>
        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-zmc-line text-zmc-ink-muted">
              <tr>
                <th className="py-2 pr-4">Date</th>
                <th className="py-2 pr-4">Admin</th>
                <th className="py-2 pr-4">Action</th>
                <th className="py-2 pr-4">Key</th>
                <th className="py-2 pr-4">Old → New</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zmc-line">
              {logs.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-4 text-center text-zmc-ink-muted">
                    No configuration changes logged yet.
                  </td>
                </tr>
              ) : (
                logs.map((l) => (
                  <tr key={l.id}>
                    <td className="py-2 pr-4 font-mono">{formatDateValue(l.createdAt)}</td>
                    <td className="py-2 pr-4">{l.changedByEmail}</td>
                    <td className="py-2 pr-4 font-medium">{l.action}</td>
                    <td className="py-2 pr-4 font-mono">{l.settingKey || '—'}</td>
                    <td className="py-2 pr-4 font-mono">
                      {l.oldValue || '—'} → {l.newValue || '—'}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
