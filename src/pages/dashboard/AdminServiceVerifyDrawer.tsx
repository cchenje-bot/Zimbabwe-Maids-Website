import {useEffect, useState} from 'react';
import {
  BadgeCheck,
  Building2,
  CheckCircle2,
  ExternalLink,
  FileCheck2,
  MapPin,
  MessageCircle,
  Phone,
  ShieldCheck,
  X,
} from 'lucide-react';
import {doc, getDoc, serverTimestamp, updateDoc} from 'firebase/firestore';
import {db, handleFirestoreError, OperationType} from '../../lib/firebase';
import {buildWhatsAppUrl, safeExternalUrl} from '../../lib/constants';
import type {
  ServiceProvider,
  ServiceProviderContactPrivate,
  ServiceProviderDocsPrivate,
  ServiceVerificationStatus,
} from '../../types/zmc';

interface AdminServiceVerifyDrawerProps {
  provider: ServiceProvider | null;
  onClose: () => void;
  onUpdated: () => Promise<void>;
}

const VERIFY_STATUSES: ServiceVerificationStatus[] = [
  'Pending Verification',
  'Documents Under Review',
  'Verified & Traceable',
  'Rejected',
];

function DocPreview({
  label,
  refText,
  url,
  checked,
  onToggle,
  requiredNote,
}: {
  label: string;
  refText?: string;
  url?: string;
  checked: boolean;
  onToggle: (v: boolean) => void;
  requiredNote?: string;
}) {
  const isDataImg = Boolean(url && url.startsWith('data:image/'));
  const hasContent = Boolean(refText?.trim() || url?.trim());
  return (
    <div className="rounded-lg border border-zmc-line bg-zmc-canvas p-3.5 space-y-2">
      <div className="flex items-start justify-between gap-2">
        <div>
          <div className="text-sm font-semibold text-zmc-ink">
            {label}{' '}
            {requiredNote && (
              <span className="text-[11px] font-normal text-zmc-ink-muted">({requiredNote})</span>
            )}
          </div>
          {refText ? (
            <div className="mt-0.5 text-xs text-zmc-ink-secondary font-mono break-all">
              {refText}
            </div>
          ) : (
            <div className="mt-0.5 text-xs text-zmc-ink-muted">
              {hasContent ? 'Document link/file attached' : 'Not submitted yet'}
            </div>
          )}
        </div>
        <label className="inline-flex shrink-0 items-center gap-1.5 rounded-md border border-zmc-line bg-zmc-surface px-2.5 py-1 text-xs font-semibold cursor-pointer">
          <input
            type="checkbox"
            checked={checked}
            onChange={(e) => onToggle(e.target.checked)}
            className="accent-zmc-green"
          />
          <span className={checked ? 'text-zmc-green' : 'text-zmc-ink-secondary'}>Verified</span>
        </label>
      </div>
      {url && (
        isDataImg ? (
          <a href={url} target="_blank" rel="noopener noreferrer" className="block">
            <img
              src={url}
              alt={`${label} preview`}
              className="max-h-40 rounded-lg border border-zmc-line object-contain bg-white"
            />
          </a>
        ) : (
          <a
            href={safeExternalUrl(url)}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-zmc-orange hover:underline"
          >
            <ExternalLink className="h-3.5 w-3.5" />
            Open Submitted Document
          </a>
        )
      )}
    </div>
  );
}

export function AdminServiceVerifyDrawer({
  provider,
  onClose,
  onUpdated,
}: AdminServiceVerifyDrawerProps) {
  const [contact, setContact] = useState<ServiceProviderContactPrivate | null>(null);
  const [docs, setDocs] = useState<ServiceProviderDocsPrivate | null>(null);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const [idVerified, setIdVerified] = useState(false);
  const [policeVerified, setPoliceVerified] = useState(false);
  const [companyProfileVerified, setCompanyProfileVerified] = useState(false);
  const [incVerified, setIncVerified] = useState(false);
  const [portfolioVerified, setPortfolioVerified] = useState(false);
  const [status, setStatus] = useState<ServiceVerificationStatus>('Pending Verification');
  const [notes, setNotes] = useState('');

  useEffect(() => {
    if (!provider) return;
    setError('');
    setIdVerified(Boolean(provider.idVerified));
    setPoliceVerified(Boolean(provider.policeClearanceVerified));
    setCompanyProfileVerified(Boolean(provider.companyProfileVerified));
    setIncVerified(Boolean(provider.certificateOfIncVerified));
    setPortfolioVerified(Boolean(provider.portfolioVerified));
    setStatus(
      provider.verificationStatus ||
        (provider.verified ? 'Verified & Traceable' : 'Pending Verification'),
    );
    setLoading(true);
    Promise.all([
      getDoc(doc(db, 'serviceProviderContacts', provider.id)).catch(() => null),
      getDoc(doc(db, 'serviceProviderDocs', provider.id)).catch(() => null),
    ])
      .then(([cSnap, dSnap]) => {
        setContact(
          cSnap?.exists()
            ? ({id: cSnap.id, ...cSnap.data()} as ServiceProviderContactPrivate)
            : null,
        );
        const docData = dSnap?.exists()
          ? ({id: dSnap.id, ...dSnap.data()} as ServiceProviderDocsPrivate)
          : null;
        setDocs(docData);
        setNotes(docData?.adminReviewNotes || '');
      })
      .finally(() => setLoading(false));
  }, [provider]);

  if (!provider) return null;

  const isCompany = (docs?.supplierType || provider.supplierType || 'Individual') === 'Company';

  const handleSave = async (nextStatus?: ServiceVerificationStatus) => {
    setSaving(true);
    setError('');
    const targetStatus = nextStatus || status;
    const isApproved = targetStatus === 'Verified & Traceable';
    try {
      await updateDoc(doc(db, 'serviceProviders', provider.id), {
        idVerified: isApproved ? true : idVerified,
        policeClearanceVerified: isApproved ? true : policeVerified,
        companyProfileVerified: isCompany ? (isApproved ? true : companyProfileVerified) : false,
        certificateOfIncVerified: isCompany ? (isApproved ? true : incVerified) : false,
        portfolioVerified: isApproved ? true : portfolioVerified,
        verificationStatus: targetStatus,
        verified: isApproved,
        updatedAt: serverTimestamp(),
      });
      if (docs) {
        await updateDoc(doc(db, 'serviceProviderDocs', provider.id), {
          adminReviewNotes: notes.trim().slice(0, 500),
          updatedAt: serverTimestamp(),
        }).catch(() => {});
      }
      await onUpdated();
      onClose();
    } catch (err) {
      setError('Could not save verification decision.');
      handleFirestoreError(err, OperationType.UPDATE, `serviceProviders/${provider.id}`);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/50 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
    >
      <div className="flex h-full w-full max-w-xl flex-col bg-zmc-surface shadow-2xl border-l border-zmc-line">
        <div className="flex items-start justify-between gap-3 border-b border-zmc-line px-6 py-4">
          <div>
            <div className="flex items-center gap-2">
              <h2 className="font-display text-xl font-bold text-zmc-ink">
                {provider.businessName}
              </h2>
              {provider.verified && <BadgeCheck className="h-5 w-5 text-zmc-green" />}
            </div>
            <p className="text-xs text-zmc-ink-muted">
              <span className="font-mono">{provider.providerCode}</span> ·{' '}
              {isCompany ? 'Company' : 'Individual'} · {provider.category} · {provider.city} –{' '}
              {provider.suburb}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close verification drawer"
            className="rounded-lg p-2 text-zmc-ink-muted hover:bg-zmc-canvas cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
          {loading ? (
            <p className="text-sm text-zmc-ink-muted">Loading confidential vetting records...</p>
          ) : (
            <>
              {/* Traceable Contact Card */}
              <div className="rounded-xl border border-zmc-line bg-zmc-canvas p-4 space-y-2">
                <h3 className="flex items-center gap-1.5 text-sm font-bold text-zmc-ink">
                  <ShieldCheck className="h-4 w-4 text-zmc-green" />
                  Traceable Contact Details (Private)
                </h3>
                {contact ? (
                  <div className="space-y-1.5 text-xs text-zmc-ink-secondary">
                    <div>
                      <strong className="text-zmc-ink">Contact Person:</strong>{' '}
                      {contact.contactName}
                    </div>
                    <div className="flex flex-wrap gap-4 font-mono">
                      <span className="inline-flex items-center gap-1">
                        <Phone className="h-3.5 w-3.5 text-zmc-ink-muted" />
                        {contact.phone}
                      </span>
                      <a
                        href={buildWhatsAppUrl(
                          contact.whatsapp,
                          `Hello ${contact.contactName}, this is Zimbabwe Maids Centre regarding verification for ${provider.businessName} (${provider.providerCode}).`,
                        )}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 font-semibold text-zmc-green hover:underline"
                      >
                        <MessageCircle className="h-3.5 w-3.5" />
                        {contact.whatsapp}
                      </a>
                    </div>
                    {contact.email && <div>Email: {contact.email}</div>}
                    {contact.physicalAddress && (
                      <div className="flex items-start gap-1">
                        <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-zmc-orange" />
                        <span>{contact.physicalAddress}</span>
                      </div>
                    )}
                  </div>
                ) : (
                  <p className="text-xs text-zmc-ink-muted">
                    No private contact record submitted yet.
                  </p>
                )}
              </div>

              {/* Submitted Documents */}
              <div className="space-y-3">
                <h3 className="flex items-center gap-1.5 text-sm font-bold text-zmc-ink">
                  <FileCheck2 className="h-4 w-4 text-zmc-orange" />
                  Mandatory Verification Documents
                </h3>

                <DocPreview
                  label="National ID"
                  refText={docs?.nationalIdNumber}
                  url={docs?.idDocUrl}
                  checked={idVerified}
                  onToggle={setIdVerified}
                  requiredNote="Required"
                />
                <DocPreview
                  label="Police Clearance"
                  refText={docs?.policeClearanceRef}
                  url={docs?.policeDocUrl}
                  checked={policeVerified}
                  onToggle={setPoliceVerified}
                  requiredNote="Required"
                />
                {isCompany && (
                  <>
                    <DocPreview
                      label="Company Profile"
                      refText={docs?.companyProfileSummary}
                      url={docs?.companyProfileUrl}
                      checked={companyProfileVerified}
                      onToggle={setCompanyProfileVerified}
                      requiredNote="Required for companies"
                    />
                    <DocPreview
                      label="Certificate of Incorporation"
                      refText={docs?.certificateOfIncRef}
                      url={docs?.certificateOfIncUrl}
                      checked={incVerified}
                      onToggle={setIncVerified}
                      requiredNote="Required for companies"
                    />
                  </>
                )}
                <DocPreview
                  label="Portfolio / Past Work Samples"
                  refText={docs?.portfolioSummary || provider.portfolioSummary}
                  url={docs?.portfolioDocUrl || docs?.portfolioUrl || provider.portfolioUrl}
                  checked={portfolioVerified}
                  onToggle={setPortfolioVerified}
                  requiredNote="Required"
                />
                {isCompany && (
                  <div className="flex items-center gap-1.5 text-[11px] text-zmc-ink-muted">
                    <Building2 className="h-3.5 w-3.5" />
                    Registered company supplier — both Company Profile and Certificate of Incorporation must be reviewed.
                  </div>
                )}
              </div>

              {/* Status & Notes */}
              <div className="space-y-3 border-t border-zmc-line pt-4">
                <div>
                  <label className="block text-xs font-semibold text-zmc-ink">
                    Verification Status
                  </label>
                  <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value as ServiceVerificationStatus)}
                    className="mt-1 w-full rounded-lg border border-zmc-line bg-zmc-surface px-3 py-2 text-sm text-zmc-ink"
                  >
                    {VERIFY_STATUSES.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-zmc-ink">
                    Internal Review Notes (visible to owner &amp; admins)
                  </label>
                  <textarea
                    rows={2}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="e.g. All docs verified. Police clearance valid until 2027..."
                    className="mt-1 w-full rounded-lg border border-zmc-line bg-zmc-canvas p-2.5 text-xs text-zmc-ink"
                  />
                </div>
                {error && <p className="text-xs text-red-600">{error}</p>}
              </div>
            </>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-zmc-line px-6 py-4 bg-zmc-canvas">
          <button
            type="button"
            disabled={saving}
            onClick={() => void handleSave()}
            className="rounded-lg border border-zmc-line bg-zmc-surface px-4 py-2 text-xs font-semibold text-zmc-ink hover:border-zmc-ink cursor-pointer"
          >
            Save Checklist &amp; Status
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={() => void handleSave('Verified & Traceable')}
            className="inline-flex items-center gap-1.5 rounded-lg bg-zmc-green px-4 py-2 text-xs font-semibold text-white hover:bg-zmc-green-hover cursor-pointer"
          >
            <CheckCircle2 className="h-4 w-4" />
            Approve Verified &amp; Traceable
          </button>
        </div>
      </div>
    </div>
  );
}
