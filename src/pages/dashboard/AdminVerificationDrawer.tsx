import {useEffect, useState} from 'react';
import {
  AlertTriangle,
  BadgeCheck,
  FileText,
  MessageCircle,
  Pencil,
  Phone,
  ShieldCheck,
  X,
} from 'lucide-react';
import {doc, getDoc, serverTimestamp, updateDoc} from 'firebase/firestore';
import {db, handleFirestoreError, OperationType} from '../../lib/firebase';
import {
  AVAILABILITY_STATUSES,
  buildWhatsAppUrl,
  daysSinceValue,
  formatDateValue,
  formatMoney,
} from '../../lib/constants';
import type {
  AvailabilityStatus,
  EmployeeContactPrivate,
  EmployeePublic,
  VerificationStatus,
} from '../../types/zmc';

interface DrawerProps {
  employee: EmployeePublic | null;
  onClose: () => void;
  onUpdated: () => Promise<void>;
  onEdit?: (employee: EmployeePublic) => void;
}

const VERIFICATION_OPTIONS: VerificationStatus[] = [
  'Unverified',
  'Phone Verified',
  'ID Verified',
  'Reference Checked',
  'Documents Verified',
  'Fully Verified',
];

export function AdminVerificationDrawer({employee, onClose, onUpdated, onEdit}: DrawerProps) {
  const [contact, setContact] = useState<EmployeeContactPrivate | null>(null);
  const [loadingContact, setLoadingContact] = useState(false);
  const [availability, setAvailability] = useState<AvailabilityStatus>('Available immediately');
  const [verification, setVerification] = useState<VerificationStatus>('Unverified');
  const [featured, setFeatured] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!employee) return;
    setAvailability(employee.availabilityStatus);
    setVerification(employee.verificationStatus);
    setFeatured(Boolean(employee.isFeatured));
    setContact(null);
    setLoadingContact(true);
    let active = true;
    getDoc(doc(db, 'employeeContacts', employee.id))
      .then((snap) => {
        if (!active) return;
        if (snap.exists()) {
          setContact({id: snap.id, ...snap.data()} as EmployeeContactPrivate);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoadingContact(false);
      });
    return () => {
      active = false;
    };
  }, [employee]);

  if (!employee) return null;

  const daysOld = daysSinceValue(employee.updatedAt);
  const isStale = daysOld !== null && daysOld > 30;

  const handleSave = async () => {
    setSaving(true);
    try {
      await updateDoc(doc(db, 'employees', employee.id), {
        availabilityStatus: availability,
        verificationStatus: verification,
        isFeatured: featured,
        updatedAt: serverTimestamp(),
      });
      await onUpdated();
      onClose();
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `employees/${employee.id}`);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/50">
      <div className="flex h-full w-full max-w-lg flex-col bg-zmc-surface shadow-2xl">
        <div className="flex items-start justify-between border-b border-zmc-line p-5">
          <div>
            <div className="font-mono text-xs text-zmc-orange font-semibold">
              {employee.employeeCode}
            </div>
            <h2 className="font-display text-xl font-bold text-zmc-ink flex items-center gap-2">
              {employee.displayName}
              {employee.verificationStatus !== 'Unverified' && (
                <BadgeCheck className="h-5 w-5 text-zmc-green" />
              )}
            </h2>
            <p className="text-xs text-zmc-ink-muted">
              {employee.category} · {employee.city} – {employee.suburb} · {employee.experienceYears}{' '}
              yrs exp
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close review drawer"
            className="rounded-lg p-1.5 text-zmc-ink-muted hover:bg-zmc-canvas cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-5 text-sm">
          {isStale && (
            <div className="flex items-start gap-2.5 rounded-lg border border-orange-200 bg-orange-50 p-3 text-xs text-zmc-orange">
              <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
              <div>
                <strong>Stale profile ({daysOld} days since last update).</strong> Reach out on
                WhatsApp to confirm availability before recommending this candidate.
              </div>
            </div>
          )}

          {/* Protected Contact & Document Record */}
          <div className="rounded-xl border border-zmc-line bg-zmc-canvas p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-sm font-bold text-zmc-ink flex items-center gap-1.5">
                <ShieldCheck className="h-4 w-4 text-zmc-green" />
                Protected Contact &amp; Verification Record
              </h3>
              <span className="font-mono text-[11px] text-zmc-ink-muted">
                Updated {formatDateValue(contact?.updatedAt || employee.updatedAt)}
              </span>
            </div>

            {loadingContact ? (
              <p className="text-xs text-zmc-ink-muted">Loading protected record...</p>
            ) : !contact ? (
              <p className="text-xs text-zmc-ink-muted">
                No private contact document found at <code>employeeContacts/{employee.id}</code>.
              </p>
            ) : (
              <div className="space-y-2 text-xs">
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <span className="text-zmc-ink-muted block">Full Legal Name</span>
                    <span className="font-semibold text-zmc-ink">{contact.fullName}</span>
                  </div>
                  <div>
                    <span className="text-zmc-ink-muted block">National ID (Masked)</span>
                    <span className="font-mono font-semibold text-zmc-ink">
                      {contact.nationalIdMasked || 'Not provided'}
                    </span>
                  </div>
                  <div>
                    <span className="text-zmc-ink-muted block">Phone</span>
                    <span className="font-mono font-semibold text-zmc-ink">{contact.phone}</span>
                  </div>
                  <div>
                    <span className="text-zmc-ink-muted block">WhatsApp</span>
                    <span className="font-mono font-semibold text-zmc-ink">{contact.whatsapp}</span>
                  </div>
                </div>
                {contact.residentialAddress && (
                  <div>
                    <span className="text-zmc-ink-muted block">Residential Address</span>
                    <span className="text-zmc-ink">{contact.residentialAddress}</span>
                  </div>
                )}
                {contact.previousEmployer && (
                  <div>
                    <span className="text-zmc-ink-muted block">Previous Employer</span>
                    <span className="text-zmc-ink">{contact.previousEmployer}</span>
                  </div>
                )}
                {contact.referencesText && (
                  <div>
                    <span className="text-zmc-ink-muted block">References</span>
                    <span className="text-zmc-ink">{contact.referencesText}</span>
                  </div>
                )}
                <div>
                  <span className="text-zmc-ink-muted flex items-center gap-1">
                    <FileText className="h-3.5 w-3.5" />
                    Documents Summary
                  </span>
                  <span className="text-zmc-ink">
                    {contact.documentsSummary || 'No documents uploaded yet.'}
                  </span>
                </div>

                <div className="flex flex-wrap gap-2 pt-2">
                  <a
                    href={buildWhatsAppUrl(
                      contact.whatsapp || contact.phone,
                      `Hello ${contact.fullName}, this is Zimbabwe Maids Centre following up on your profile (${employee.employeeCode}) to confirm your current availability.`,
                    )}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-lg bg-zmc-green px-3 py-1.5 text-xs font-semibold text-white hover:bg-zmc-green-hover"
                  >
                    <MessageCircle className="h-3.5 w-3.5" />
                    WhatsApp Check-In
                  </a>
                  <a
                    href={`tel:${contact.phone}`}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-zmc-line bg-zmc-surface px-3 py-1.5 text-xs font-semibold text-zmc-ink hover:border-zmc-orange"
                  >
                    <Phone className="h-3.5 w-3.5" />
                    Call
                  </a>
                </div>
              </div>
            )}
          </div>

          {/* Public Snapshot */}
          <div className="grid grid-cols-2 gap-3 text-xs rounded-xl border border-zmc-line p-4">
            <div>
              <span className="text-zmc-ink-muted block">Expected Salary</span>
              <span className="font-mono font-semibold text-zmc-ink tabular-nums">
                {formatMoney(employee.preferredSalaryMin || 0)}
                {employee.preferredSalaryMax ? `–${formatMoney(employee.preferredSalaryMax)}` : ''}
              </span>
            </div>
            <div>
              <span className="text-zmc-ink-muted block">Arrangement</span>
              <span className="font-semibold text-zmc-ink">
                {employee.arrangement || '—'} · {employee.accommodation || '—'}
              </span>
            </div>
            <div className="col-span-2">
              <span className="text-zmc-ink-muted block">Skills / Qualifications</span>
              <span className="text-zmc-ink">
                {[employee.skills, employee.qualifications].filter(Boolean).join(' · ') || '—'}
              </span>
            </div>
          </div>

          {/* Admin Review Controls */}
          <div className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-zmc-ink">Verification Badge</label>
              <select
                value={verification}
                onChange={(e) => setVerification(e.target.value as VerificationStatus)}
                className="mt-1 w-full rounded-lg border border-zmc-line bg-zmc-surface px-3 py-2 text-sm"
              >
                {VERIFICATION_OPTIONS.map((v) => (
                  <option key={v} value={v}>
                    {v}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-zmc-ink">Availability Status</label>
              <select
                value={availability}
                onChange={(e) => setAvailability(e.target.value as AvailabilityStatus)}
                className="mt-1 w-full rounded-lg border border-zmc-line bg-zmc-surface px-3 py-2 text-sm"
              >
                {AVAILABILITY_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
            <label className="flex items-center justify-between rounded-lg border border-zmc-line p-3 text-sm cursor-pointer">
              <div>
                <div className="font-semibold text-zmc-ink">Featured Profile ($5 promo)</div>
                <div className="text-xs text-zmc-ink-muted">
                  Prioritises candidate in homepage and directory results.
                </div>
              </div>
              <input
                type="checkbox"
                checked={featured}
                onChange={(e) => setFeatured(e.target.checked)}
                className="h-4 w-4 accent-zmc-orange"
              />
            </label>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-zmc-line p-4">
          <div>
            {onEdit && (
              <button
                type="button"
                onClick={() => {
                  const target = employee;
                  onClose();
                  onEdit(target);
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-zmc-line bg-zmc-surface px-3.5 py-2 text-xs font-semibold text-zmc-ink hover:border-zmc-orange cursor-pointer"
              >
                <Pencil className="h-3.5 w-3.5" />
                Edit Full Profile
              </button>
            )}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-zmc-line px-4 py-2 text-sm font-semibold text-zmc-ink hover:bg-zmc-canvas cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleSave()}
              className="rounded-lg bg-zmc-orange px-5 py-2 text-sm font-semibold text-white hover:bg-zmc-orange-hover disabled:opacity-60 cursor-pointer"
            >
              {saving ? 'Saving...' : 'Save Review'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
