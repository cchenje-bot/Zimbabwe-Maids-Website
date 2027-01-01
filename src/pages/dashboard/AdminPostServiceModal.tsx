import {useState, type FormEvent} from 'react';
import {BadgeCheck, Wrench, X} from 'lucide-react';
import {addDoc, collection, doc, serverTimestamp, setDoc} from 'firebase/firestore';
import {db, formatCode} from '../../lib/firebase';
import {useAuth} from '../../context/AuthContext';
import {ZIMBABWE_CITIES} from '../../lib/constants';
import type {ServiceSupplierType} from '../../types/zmc';

interface AdminPostServiceModalProps {
  open: boolean;
  onClose: () => void;
  onSaved: () => Promise<void>;
}

export function AdminPostServiceModal({open, onClose, onSaved}: AdminPostServiceModalProps) {
  const {firebaseUser, profile, categories} = useAuth();
  const [supplierType, setSupplierType] = useState<ServiceSupplierType>('Individual');
  const [businessName, setBusinessName] = useState('');
  const [ownerName, setOwnerName] = useState('');
  const [category, setCategory] = useState(categories.homeServiceCategories[0] || 'House cleaning');
  const [city, setCity] = useState('Harare');
  const [suburb, setSuburb] = useState('');
  const [basePrice, setBasePrice] = useState(25);
  const [unit, setUnit] = useState('visit');
  const [description, setDescription] = useState('');
  const [availability, setAvailability] = useState('Mon – Sat');
  const [phone, setPhone] = useState('');
  const [whatsapp, setWhatsapp] = useState('');
  const [email, setEmail] = useState('');
  const [physicalAddress, setPhysicalAddress] = useState('');
  const [nationalIdNumber, setNationalIdNumber] = useState('');
  const [policeClearanceRef, setPoliceClearanceRef] = useState('');
  const [companyProfileSummary, setCompanyProfileSummary] = useState('');
  const [certificateOfIncRef, setCertificateOfIncRef] = useState('');
  const [portfolioSummary, setPortfolioSummary] = useState('');
  const [portfolioUrl, setPortfolioUrl] = useState('');
  const [markVerified, setMarkVerified] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  if (!open) return null;

  const isCompany = supplierType === 'Company';

  const resetForm = () => {
    setSupplierType('Individual');
    setBusinessName('');
    setOwnerName('');
    setCategory(categories.homeServiceCategories[0] || 'House cleaning');
    setCity('Harare');
    setSuburb('');
    setBasePrice(25);
    setUnit('visit');
    setDescription('');
    setAvailability('Mon – Sat');
    setPhone('');
    setWhatsapp('');
    setEmail('');
    setPhysicalAddress('');
    setNationalIdNumber('');
    setPoliceClearanceRef('');
    setCompanyProfileSummary('');
    setCertificateOfIncRef('');
    setPortfolioSummary('');
    setPortfolioUrl('');
    setMarkVerified(false);
    setError('');
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!firebaseUser || !profile) return;
    setError('');

    const cleanBiz = businessName.trim();
    const cleanSuburb = suburb.trim();
    const cleanPhone = phone.trim();
    const cleanWa = (whatsapp.trim() || cleanPhone).trim();

    if (cleanBiz.length < 2) {
      setError('Business or provider name must be at least 2 characters.');
      return;
    }
    if (cleanSuburb.length < 2) {
      setError('Please enter a suburb or service area.');
      return;
    }
    if (cleanPhone.length < 5) {
      setError('Please enter a valid phone number.');
      return;
    }

    const safePortfolioUrl = portfolioUrl.trim();
    if (safePortfolioUrl && !/^https?:\/\//i.test(safePortfolioUrl)) {
      setError('Portfolio link must start with http:// or https://.');
      return;
    }

    setSaving(true);
    try {
      const providerRef = doc(collection(db, 'serviceProviders'));
      const providerCode = formatCode('ZMC-SVC');
      const idSubmitted = nationalIdNumber.trim().length > 0;
      const policeClearanceSubmitted = policeClearanceRef.trim().length > 0;
      const companyProfileSubmitted = isCompany && companyProfileSummary.trim().length > 0;
      const certificateOfIncSubmitted = isCompany && certificateOfIncRef.trim().length > 0;
      const portfolioSubmitted =
        portfolioSummary.trim().length > 0 || safePortfolioUrl.length > 0;

      const publicPayload = {
        ownerUid: firebaseUser.uid,
        providerCode,
        businessName: cleanBiz.slice(0, 120),
        ownerName: (ownerName.trim() || cleanBiz).slice(0, 100),
        supplierType,
        category: category.slice(0, 80),
        city: city.slice(0, 80),
        suburb: cleanSuburb.slice(0, 80),
        basePrice: Math.max(0, Math.min(50000, Number(basePrice) || 0)),
        unit: (unit.trim() || 'visit').slice(0, 40),
        description: description.trim().slice(0, 500),
        availability: (availability.trim() || 'Mon – Sat').slice(0, 60),
        portfolioSummary: portfolioSummary.trim().slice(0, 500),
        portfolioUrl: safePortfolioUrl.slice(0, 500),
        verificationStatus: markVerified
          ? 'Verified & Traceable'
          : idSubmitted || policeClearanceSubmitted || portfolioSubmitted
            ? 'Documents Under Review'
            : 'Pending Verification',
        idSubmitted,
        policeClearanceSubmitted,
        companyProfileSubmitted,
        certificateOfIncSubmitted,
        portfolioSubmitted,
        idVerified: markVerified && idSubmitted,
        policeClearanceVerified: markVerified && policeClearanceSubmitted,
        companyProfileVerified: markVerified && companyProfileSubmitted,
        certificateOfIncVerified: markVerified && certificateOfIncSubmitted,
        portfolioVerified: markVerified && portfolioSubmitted,
        verified: markVerified,
        ratingAvg: 0,
        reviewCount: 0,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };

      const contactPayload = {
        ownerUid: firebaseUser.uid,
        providerCode,
        contactName: (ownerName.trim() || cleanBiz).slice(0, 120),
        phone: cleanPhone.slice(0, 40),
        whatsapp: cleanWa.slice(0, 40),
        email: email.trim().slice(0, 200),
        physicalAddress: physicalAddress.trim().slice(0, 240),
        updatedAt: serverTimestamp(),
      };

      const docsPayload = {
        ownerUid: firebaseUser.uid,
        providerCode,
        supplierType,
        nationalIdNumber: nationalIdNumber.trim().slice(0, 60),
        policeClearanceRef: policeClearanceRef.trim().slice(0, 80),
        companyProfileSummary: companyProfileSummary.trim().slice(0, 600),
        certificateOfIncRef: certificateOfIncRef.trim().slice(0, 80),
        portfolioSummary: portfolioSummary.trim().slice(0, 600),
        portfolioUrl: safePortfolioUrl.slice(0, 500),
        adminReviewNotes: `Posted by admin ${profile.email}`.slice(0, 500),
        updatedAt: serverTimestamp(),
      };

      await setDoc(providerRef, publicPayload);
      await setDoc(doc(db, 'serviceProviderContacts', providerRef.id), contactPayload);
      await setDoc(doc(db, 'serviceProviderDocs', providerRef.id), docsPayload);
      await addDoc(collection(db, 'auditLogs'), {
        changedByUid: firebaseUser.uid,
        changedByEmail: profile.email,
        action: 'Posted home service provider profile',
        settingKey: providerCode,
        oldValue: 'none',
        newValue: `${cleanBiz} (${supplierType}, ${category})`.slice(0, 240),
        createdAt: serverTimestamp(),
      });

      resetForm();
      await onSaved();
      onClose();
    } catch (err) {
      setError(
        err instanceof Error
          ? `Could not save supplier profile: ${err.message}`
          : 'Could not save supplier profile. Check your admin permissions and fields.',
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
      <div className="flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-zmc-line bg-zmc-surface shadow-2xl">
        <div className="flex items-center justify-between border-b border-zmc-line px-6 py-4">
          <div className="flex items-center gap-2.5">
            <Wrench className="h-5 w-5 text-zmc-orange" />
            <div>
              <h2 className="font-display text-lg font-bold text-zmc-ink">
                Post Home Service Provider Profile
              </h2>
              <p className="text-xs text-zmc-ink-muted">
                Private contacts and verification documents are stored separately and protected.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="rounded-lg p-1.5 text-zmc-ink-muted hover:bg-zmc-canvas cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="overflow-y-auto p-6 space-y-5">
          <div className="grid grid-cols-2 gap-2 rounded-lg border border-zmc-line bg-zmc-canvas p-1 text-xs font-semibold">
            {(['Individual', 'Company'] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setSupplierType(t)}
                className={`rounded-md py-2 cursor-pointer ${
                  supplierType === t ? 'bg-zmc-surface text-zmc-ink shadow-xs' : 'text-zmc-ink-muted'
                }`}
              >
                {t} Supplier
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-zmc-ink-secondary">
                {isCompany ? 'Company / Trading Name *' : 'Provider / Service Name *'}
              </label>
              <input
                type="text"
                required
                value={businessName}
                onChange={(e) => setBusinessName(e.target.value)}
                placeholder={isCompany ? 'e.g. CleanPro Zimbabwe Pvt Ltd' : 'e.g. Tatenda Plumbing'}
                className="mt-1 w-full rounded-lg border border-zmc-line bg-zmc-surface px-3 py-2 text-sm text-zmc-ink"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-zmc-ink-secondary">
                Contact Person Full Name
              </label>
              <input
                type="text"
                value={ownerName}
                onChange={(e) => setOwnerName(e.target.value)}
                placeholder="e.g. Tatenda Moyo"
                className="mt-1 w-full rounded-lg border border-zmc-line bg-zmc-surface px-3 py-2 text-sm text-zmc-ink"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-zmc-ink-secondary">
                Service Category *
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="mt-1 w-full rounded-lg border border-zmc-line bg-zmc-surface px-3 py-2 text-sm text-zmc-ink"
              >
                {categories.homeServiceCategories.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-zmc-ink-secondary">City *</label>
              <select
                value={city}
                onChange={(e) => setCity(e.target.value)}
                className="mt-1 w-full rounded-lg border border-zmc-line bg-zmc-surface px-3 py-2 text-sm text-zmc-ink"
              >
                {ZIMBABWE_CITIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-zmc-ink-secondary">
                Suburb / Coverage Area *
              </label>
              <input
                type="text"
                required
                value={suburb}
                onChange={(e) => setSuburb(e.target.value)}
                placeholder="e.g. Borrowdale / Harare North"
                className="mt-1 w-full rounded-lg border border-zmc-line bg-zmc-surface px-3 py-2 text-sm text-zmc-ink"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-xs font-medium text-zmc-ink-secondary">
                  Base Rate ($)
                </label>
                <input
                  type="number"
                  min={0}
                  step="0.5"
                  value={basePrice}
                  onChange={(e) => setBasePrice(Number(e.target.value))}
                  className="mt-1 w-full rounded-lg border border-zmc-line bg-zmc-surface px-3 py-2 font-mono text-sm text-zmc-ink tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-zmc-ink-secondary">Unit</label>
                <input
                  type="text"
                  value={unit}
                  onChange={(e) => setUnit(e.target.value)}
                  placeholder="visit / job / hr"
                  className="mt-1 w-full rounded-lg border border-zmc-line bg-zmc-surface px-3 py-2 text-sm text-zmc-ink"
                />
              </div>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-zmc-ink-secondary">
              Service Description
            </label>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Services offered, equipment, team size, guarantees..."
              className="mt-1 w-full rounded-lg border border-zmc-line bg-zmc-surface px-3 py-2 text-sm text-zmc-ink"
            />
          </div>

          <div className="rounded-xl border border-zmc-line bg-zmc-canvas p-4 space-y-3">
            <div className="text-xs font-semibold text-zmc-ink">
              Protected Contact Details (Unlocked only by Client Day/Month Pass)
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <input
                type="tel"
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="Phone Number *"
                className="w-full rounded-lg border border-zmc-line bg-zmc-surface px-3 py-2 text-sm text-zmc-ink"
              />
              <input
                type="tel"
                value={whatsapp}
                onChange={(e) => setWhatsapp(e.target.value)}
                placeholder="WhatsApp (defaults to phone)"
                className="w-full rounded-lg border border-zmc-line bg-zmc-surface px-3 py-2 text-sm text-zmc-ink"
              />
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Email address (optional)"
                className="w-full rounded-lg border border-zmc-line bg-zmc-surface px-3 py-2 text-sm text-zmc-ink"
              />
              <input
                type="text"
                value={physicalAddress}
                onChange={(e) => setPhysicalAddress(e.target.value)}
                placeholder="Physical address (optional)"
                className="w-full rounded-lg border border-zmc-line bg-zmc-surface px-3 py-2 text-sm text-zmc-ink"
              />
            </div>
          </div>

          <div className="rounded-xl border border-zmc-line bg-zmc-canvas p-4 space-y-3">
            <div className="text-xs font-semibold text-zmc-ink">
              Verification Records (Admin &amp; Owner Only)
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <input
                type="text"
                value={nationalIdNumber}
                onChange={(e) => setNationalIdNumber(e.target.value)}
                placeholder="National ID Number"
                className="w-full rounded-lg border border-zmc-line bg-zmc-surface px-3 py-2 text-sm text-zmc-ink"
              />
              <input
                type="text"
                value={policeClearanceRef}
                onChange={(e) => setPoliceClearanceRef(e.target.value)}
                placeholder="Police Clearance Ref / Date"
                className="w-full rounded-lg border border-zmc-line bg-zmc-surface px-3 py-2 text-sm text-zmc-ink"
              />
              {isCompany && (
                <>
                  <input
                    type="text"
                    value={certificateOfIncRef}
                    onChange={(e) => setCertificateOfIncRef(e.target.value)}
                    placeholder="Certificate of Incorporation Ref"
                    className="w-full rounded-lg border border-zmc-line bg-zmc-surface px-3 py-2 text-sm text-zmc-ink"
                  />
                  <input
                    type="text"
                    value={companyProfileSummary}
                    onChange={(e) => setCompanyProfileSummary(e.target.value)}
                    placeholder="Company Profile Summary"
                    className="w-full rounded-lg border border-zmc-line bg-zmc-surface px-3 py-2 text-sm text-zmc-ink"
                  />
                </>
              )}
              <input
                type="text"
                value={portfolioSummary}
                onChange={(e) => setPortfolioSummary(e.target.value)}
                placeholder="Portfolio summary (past jobs)"
                className="w-full rounded-lg border border-zmc-line bg-zmc-surface px-3 py-2 text-sm text-zmc-ink"
              />
              <input
                type="url"
                value={portfolioUrl}
                onChange={(e) => setPortfolioUrl(e.target.value)}
                placeholder="Portfolio link (https://...)"
                className="w-full rounded-lg border border-zmc-line bg-zmc-surface px-3 py-2 text-sm text-zmc-ink"
              />
            </div>
            <label className="flex items-center gap-2 pt-1 text-xs font-medium text-zmc-ink cursor-pointer">
              <input
                type="checkbox"
                checked={markVerified}
                onChange={(e) => setMarkVerified(e.target.checked)}
                className="h-4 w-4 accent-zmc-green"
              />
              <BadgeCheck className="h-4 w-4 text-zmc-green" />
              Mark as Verified &amp; Traceable immediately
            </label>
          </div>

          {error && <p className="text-xs font-medium text-red-600">{error}</p>}

          <div className="flex justify-end gap-2 pt-2 border-t border-zmc-line">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-zmc-line px-4 py-2 text-sm font-semibold text-zmc-ink hover:bg-zmc-canvas cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-zmc-orange px-5 py-2 text-sm font-semibold text-white hover:bg-zmc-orange-hover disabled:opacity-60 cursor-pointer"
            >
              {saving ? 'Posting Profile...' : 'Post Supplier Profile'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
