import {useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent} from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  ImagePlus,
  ShieldCheck,
  Trash2,
  Upload,
  UserPlus,
  X,
} from 'lucide-react';
import {
  addDoc,
  collection,
  doc,
  getDoc,
  serverTimestamp,
  setDoc,
} from 'firebase/firestore';
import {db, formatCode} from '../../lib/firebase';
import {useAuth} from '../../context/AuthContext';
import {
  ACCOMMODATION_TYPES,
  AVAILABILITY_STATUSES,
  downloadCsv,
  EMPLOYMENT_TYPES,
  ZIMBABWE_CITIES,
} from '../../lib/constants';
import type {
  AvailabilityStatus,
  EmployeeContactPrivate,
  EmployeePublic,
  VerificationStatus,
} from '../../types/zmc';

const VERIFICATION_OPTIONS: VerificationStatus[] = [
  'Unverified',
  'Phone Verified',
  'ID Verified',
  'Reference Checked',
  'Documents Verified',
  'Fully Verified',
];

interface AdminEmployeeUploadModalProps {
  open: boolean;
  editingEmployee?: EmployeePublic | null;
  onClose: () => void;
  onSaved: () => Promise<void>;
}

interface ParsedCsvRow {
  rowNum: number;
  displayName: string;
  fullName: string;
  age: number;
  gender: 'Female' | 'Male' | 'Other';
  city: string;
  suburb: string;
  category: string;
  experienceYears: number;
  preferredSalaryMin: number;
  preferredSalaryMax: number;
  arrangement: string;
  accommodation: string;
  availabilityStatus: AvailabilityStatus;
  verificationStatus: VerificationStatus;
  isFeatured: boolean;
  skills: string;
  languages: string;
  qualifications: string;
  bio: string;
  phone: string;
  whatsapp: string;
  alternativeContact: string;
  residentialAddress: string;
  nationalIdMasked: string;
  maritalStatus: string;
  previousEmployer: string;
  referencesText: string;
  documentsSummary: string;
  error?: string;
}

function isSafePhotoInput(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed) return true;
  if (/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(trimmed)) {
    return trimmed.length <= 150000;
  }
  return trimmed.length <= 500 && /^(https?:\/\/|\/)/i.test(trimmed);
}

function compressImageToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!file.type.startsWith('image/')) {
      reject(new Error('Please select a JPG, PNG, or WebP image file.'));
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      reject(new Error('Image must be under 10 MB before compression.'));
      return;
    }
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read image file.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Could not decode selected image.'));
      img.onload = () => {
        const maxSide = 440;
        const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas context unavailable.'));
          return;
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        let quality = 0.8;
        let dataUrl = canvas.toDataURL('image/jpeg', quality);
        while (dataUrl.length > 140000 && quality > 0.35) {
          quality -= 0.1;
          dataUrl = canvas.toDataURL('image/jpeg', quality);
        }
        if (dataUrl.length > 150000) {
          reject(new Error('Compressed image is still too large. Try a smaller photo.'));
          return;
        }
        resolve(dataUrl);
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

function parseCsvLine(line: string): string[] {
  const out: string[] = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"' && line[i + 1] === '"') {
        cur += '"';
        i += 1;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cur += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      out.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  out.push(cur.trim());
  return out;
}

export function AdminEmployeeUploadModal({
  open,
  editingEmployee,
  onClose,
  onSaved,
}: AdminEmployeeUploadModalProps) {
  const {firebaseUser, categories} = useAuth();
  const isEditing = Boolean(editingEmployee);
  const [mode, setMode] = useState<'single' | 'csv'>('single');
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const csvInputRef = useRef<HTMLInputElement | null>(null);

  // Public Profile fields
  const [employeeCode, setEmployeeCode] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [age, setAge] = useState('28');
  const [gender, setGender] = useState<'Female' | 'Male' | 'Other'>('Female');
  const [city, setCity] = useState('Harare');
  const [suburb, setSuburb] = useState('');
  const [category, setCategory] = useState('Maids');
  const [experienceYears, setExperienceYears] = useState('3');
  const [preferredSalaryMin, setPreferredSalaryMin] = useState('150');
  const [preferredSalaryMax, setPreferredSalaryMax] = useState('220');
  const [arrangement, setArrangement] = useState('Full-time');
  const [accommodation, setAccommodation] = useState('Stay-in / Live-in');
  const [availabilityStatus, setAvailabilityStatus] =
    useState<AvailabilityStatus>('Available immediately');
  const [verificationStatus, setVerificationStatus] =
    useState<VerificationStatus>('Phone Verified');
  const [isFeatured, setIsFeatured] = useState(false);
  const [earliestStartDate, setEarliestStartDate] = useState('');
  const [preferredOffDays, setPreferredOffDays] = useState('');
  const [skills, setSkills] = useState('');
  const [languages, setLanguages] = useState('English, Shona');
  const [qualifications, setQualifications] = useState('');
  const [bio, setBio] = useState('');
  const [photoUrl, setPhotoUrl] = useState('');
  const [photoBusy, setPhotoBusy] = useState(false);

  // Private Contact fields
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [whatsapp, setWhatsapp] = useState('');
  const [alternativeContact, setAlternativeContact] = useState('');
  const [residentialAddress, setResidentialAddress] = useState('');
  const [nationalIdMasked, setNationalIdMasked] = useState('');
  const [maritalStatus, setMaritalStatus] = useState('');
  const [previousEmployer, setPreviousEmployer] = useState('');
  const [referencesText, setReferencesText] = useState('');
  const [documentsSummary, setDocumentsSummary] = useState('');

  // State
  const [loadingContact, setLoadingContact] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  // CSV Bulk Import state
  const [csvRows, setCsvRows] = useState<ParsedCsvRow[]>([]);
  const [csvImporting, setCsvImporting] = useState(false);
  const [csvProgress, setCsvProgress] = useState('');

  const domesticCats = useMemo(
    () => (categories.domesticCategories.length > 0 ? categories.domesticCategories : ['Maids']),
    [categories.domesticCategories],
  );

  useEffect(() => {
    if (!open) return;
    setError('');
    setSuccessMsg('');
    setCsvRows([]);
    setCsvProgress('');
    setMode('single');

    if (editingEmployee) {
      setEmployeeCode(editingEmployee.employeeCode);
      setDisplayName(editingEmployee.displayName);
      setAge(String(editingEmployee.age));
      setGender(editingEmployee.gender || 'Female');
      setCity(editingEmployee.city || 'Harare');
      setSuburb(editingEmployee.suburb || '');
      setCategory(editingEmployee.category || domesticCats[0]);
      setExperienceYears(String(editingEmployee.experienceYears ?? 0));
      setPreferredSalaryMin(String(editingEmployee.preferredSalaryMin ?? 0));
      setPreferredSalaryMax(String(editingEmployee.preferredSalaryMax ?? 0));
      setArrangement(editingEmployee.arrangement || 'Full-time');
      setAccommodation(editingEmployee.accommodation || 'Stay-in / Live-in');
      setAvailabilityStatus(editingEmployee.availabilityStatus);
      setVerificationStatus(editingEmployee.verificationStatus);
      setIsFeatured(Boolean(editingEmployee.isFeatured));
      setEarliestStartDate(editingEmployee.earliestStartDate || '');
      setPreferredOffDays(editingEmployee.preferredOffDays || '');
      setSkills(editingEmployee.skills || '');
      setLanguages(editingEmployee.languages || 'English, Shona');
      setQualifications(editingEmployee.qualifications || '');
      setBio(editingEmployee.bio || '');
      setPhotoUrl(editingEmployee.photoUrl || '');

      // Load protected contact details
      setLoadingContact(true);
      setFullName(editingEmployee.displayName);
      setPhone('');
      setWhatsapp('');
      setAlternativeContact('');
      setResidentialAddress('');
      setNationalIdMasked('');
      setMaritalStatus('');
      setPreviousEmployer('');
      setReferencesText('');
      setDocumentsSummary('');

      let active = true;
      getDoc(doc(db, 'employeeContacts', editingEmployee.id))
        .then((snap) => {
          if (!active || !snap.exists()) return;
          const c = snap.data() as EmployeeContactPrivate;
          setFullName(c.fullName || editingEmployee.displayName);
          setPhone(c.phone || '');
          setWhatsapp(c.whatsapp || '');
          setAlternativeContact(c.alternativeContact || '');
          setResidentialAddress(c.residentialAddress || '');
          setNationalIdMasked(c.nationalIdMasked || '');
          setMaritalStatus(c.maritalStatus || '');
          setPreviousEmployer(c.previousEmployer || '');
          setReferencesText(c.referencesText || '');
          setDocumentsSummary(c.documentsSummary || '');
        })
        .catch(() => {})
        .finally(() => {
          if (active) setLoadingContact(false);
        });
      return () => {
        active = false;
      };
    }

    // Reset for new upload
    setEmployeeCode(formatCode('ZMC-EMP'));
    setDisplayName('');
    setAge('28');
    setGender('Female');
    setCity('Harare');
    setSuburb('');
    setCategory(domesticCats[0]);
    setExperienceYears('3');
    setPreferredSalaryMin('150');
    setPreferredSalaryMax('220');
    setArrangement('Full-time');
    setAccommodation('Stay-in / Live-in');
    setAvailabilityStatus('Available immediately');
    setVerificationStatus('Phone Verified');
    setIsFeatured(false);
    setEarliestStartDate('');
    setPreferredOffDays('');
    setSkills('');
    setLanguages('English, Shona');
    setQualifications('');
    setBio('');
    setPhotoUrl('');
    setFullName('');
    setPhone('');
    setWhatsapp('');
    setAlternativeContact('');
    setResidentialAddress('');
    setNationalIdMasked('');
    setMaritalStatus('');
    setPreviousEmployer('');
    setReferencesText('');
    setDocumentsSummary('');
  }, [open, editingEmployee, domesticCats]);

  if (!open) return null;

  const handlePhotoFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setPhotoBusy(true);
    setError('');
    try {
      const dataUrl = await compressImageToDataUrl(file);
      setPhotoUrl(dataUrl);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to process photo.');
    } finally {
      setPhotoBusy(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleSubmitSingle = async (e: FormEvent) => {
    e.preventDefault();
    if (!firebaseUser) return;
    setError('');
    setSuccessMsg('');

    const cleanName = displayName.trim();
    const cleanFull = (fullName || cleanName).trim();
    const cleanSuburb = suburb.trim();
    const cleanCode = (employeeCode || formatCode('ZMC-EMP')).trim();
    const cleanPhone = phone.trim();
    const cleanWa = (whatsapp || cleanPhone).trim();
    const ageNum = Math.round(Number(age));
    const expNum = Math.round(Number(experienceYears));
    const salMin = Number(preferredSalaryMin) || 0;
    const salMax = Number(preferredSalaryMax) || 0;

    if (cleanName.length < 2) {
      setError('Display name must be at least 2 characters.');
      return;
    }
    if (cleanSuburb.length < 2) {
      setError('Please enter the candidate suburb.');
      return;
    }
    if (!Number.isFinite(ageNum) || ageNum < 18 || ageNum > 80) {
      setError('Age must be between 18 and 80.');
      return;
    }
    if (!Number.isFinite(expNum) || expNum < 0 || expNum > 60) {
      setError('Experience years must be between 0 and 60.');
      return;
    }
    if (cleanPhone.length < 5 || cleanWa.length < 5) {
      setError('Please provide valid phone and WhatsApp numbers (saved privately).');
      return;
    }
    if (!isSafePhotoInput(photoUrl)) {
      setError('Photo must be a valid https:// URL or an uploaded JPG/PNG/WebP image under 150KB.');
      return;
    }

    setSaving(true);
    try {
      const empRef = editingEmployee
        ? doc(db, 'employees', editingEmployee.id)
        : doc(collection(db, 'employees'));
      const ownerUid = editingEmployee?.ownerUid || firebaseUser.uid;

      const publicPayload: Record<string, unknown> = {
        ownerUid,
        employeeCode: cleanCode.slice(0, 40),
        displayName: cleanName.slice(0, 80),
        age: ageNum,
        gender,
        city: city.trim().slice(0, 80),
        suburb: cleanSuburb.slice(0, 80),
        category: category.trim().slice(0, 80),
        experienceYears: expNum,
        preferredSalaryMin: Math.max(0, Math.min(20000, salMin)),
        preferredSalaryMax: Math.max(0, Math.min(20000, salMax)),
        arrangement: arrangement.slice(0, 60),
        accommodation: accommodation.slice(0, 60),
        availabilityStatus,
        earliestStartDate: earliestStartDate.slice(0, 30),
        preferredOffDays: preferredOffDays.slice(0, 60),
        skills: skills.slice(0, 400),
        languages: languages.slice(0, 200),
        qualifications: qualifications.slice(0, 300),
        bio: bio.slice(0, 800),
        photoUrl: photoUrl.trim(),
        verificationStatus,
        isFeatured,
        ratingAvg: editingEmployee?.ratingAvg ?? 0,
        reviewCount: editingEmployee?.reviewCount ?? 0,
        createdAt: editingEmployee?.createdAt || serverTimestamp(),
        updatedAt: serverTimestamp(),
      };

      const contactPayload: Record<string, unknown> = {
        ownerUid,
        employeeCode: cleanCode.slice(0, 40),
        fullName: cleanFull.slice(0, 120),
        phone: cleanPhone.slice(0, 40),
        whatsapp: cleanWa.slice(0, 40),
        alternativeContact: alternativeContact.slice(0, 60),
        residentialAddress: residentialAddress.slice(0, 240),
        nationalIdMasked: nationalIdMasked.slice(0, 40),
        maritalStatus: maritalStatus.slice(0, 40),
        previousEmployer: previousEmployer.slice(0, 200),
        referencesText: referencesText.slice(0, 500),
        documentsSummary: documentsSummary.slice(0, 600),
        updatedAt: serverTimestamp(),
      };

      await setDoc(empRef, publicPayload);
      await setDoc(doc(db, 'employeeContacts', empRef.id), contactPayload);
      await addDoc(collection(db, 'auditLogs'), {
        changedByUid: firebaseUser.uid,
        changedByEmail: firebaseUser.email || 'admin',
        action: editingEmployee ? 'Updated employee profile' : 'Uploaded employee profile',
        settingKey: cleanCode.slice(0, 80),
        oldValue: editingEmployee ? editingEmployee.displayName : 'none',
        newValue: `${cleanName} (${category}, ${verificationStatus})`.slice(0, 240),
        createdAt: serverTimestamp(),
      });

      await onSaved();
      onClose();
    } catch (err) {
      setError(
        err instanceof Error
          ? `Could not save employee profile: ${err.message}`
          : 'Could not save employee profile. Please check your permissions and fields.',
      );
    } finally {
      setSaving(false);
    }
  };

  const handleDownloadCsvTemplate = () => {
    downloadCsv('zmc-employee-upload-template.csv', [
      {
        displayName: 'Rudo Moyo',
        fullName: 'Rudo Tendai Moyo',
        age: 32,
        gender: 'Female',
        city: 'Harare',
        suburb: 'Avondale',
        category: 'Maids',
        experienceYears: 6,
        preferredSalaryMin: 180,
        preferredSalaryMax: 230,
        arrangement: 'Full-time',
        accommodation: 'Stay-in / Live-in',
        availabilityStatus: 'Available immediately',
        verificationStatus: 'Phone Verified',
        isFeatured: false,
        skills: 'Deep cleaning, laundry, ironing, meal prep',
        languages: 'English, Shona',
        qualifications: 'First Aid certificate',
        bio: 'Reliable and experienced housekeeper with strong family references.',
        phone: '0772123456',
        whatsapp: '0772123456',
        alternativeContact: '0712000111',
        residentialAddress: '14 Example Rd, Glen View, Harare',
        nationalIdMasked: '63-XXXX45A63',
        maritalStatus: 'Married',
        previousEmployer: 'Mrs Chikwanda (Borrowdale)',
        referencesText: 'Mrs Chikwanda - 0772999888 (3 years)',
        documentsSummary: 'ID copy checked, 2 verbal references verified',
      },
    ]);
  };

  const handleCsvSelected = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError('');
    setSuccessMsg('');
    try {
      const text = await file.text();
      const lines = text
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter(Boolean);
      if (lines.length < 2) {
        setError('CSV must include a header row and at least one candidate row.');
        setCsvRows([]);
        return;
      }
      const headers = parseCsvLine(lines[0]).map((h) => h.toLowerCase().trim());
      const getVal = (cells: string[], key: string) => {
        const idx = headers.indexOf(key.toLowerCase());
        return idx >= 0 ? (cells[idx] || '').trim() : '';
      };

      const parsed: ParsedCsvRow[] = lines.slice(1).map((line, i) => {
        const cells = parseCsvLine(line);
        const dName = getVal(cells, 'displayName') || getVal(cells, 'name');
        const fName = getVal(cells, 'fullName') || dName;
        const rawAge = Math.round(Number(getVal(cells, 'age') || 0));
        const rawGender = getVal(cells, 'gender');
        const g: 'Female' | 'Male' | 'Other' =
          rawGender === 'Male' || rawGender === 'Other' ? rawGender : 'Female';
        const cCity = getVal(cells, 'city') || 'Harare';
        const cSuburb = getVal(cells, 'suburb') || 'CBD';
        const cCat = getVal(cells, 'category') || domesticCats[0];
        const exp = Math.max(0, Math.min(60, Math.round(Number(getVal(cells, 'experienceYears') || 0))));
        const sMin = Math.max(0, Math.min(20000, Number(getVal(cells, 'preferredSalaryMin') || 0)));
        const sMax = Math.max(0, Math.min(20000, Number(getVal(cells, 'preferredSalaryMax') || 0)));
        const arr = getVal(cells, 'arrangement') || 'Full-time';
        const acc = getVal(cells, 'accommodation') || 'Stay-in / Live-in';
        const rawAvail = getVal(cells, 'availabilityStatus');
        const avail: AvailabilityStatus = (AVAILABILITY_STATUSES as readonly string[]).includes(rawAvail)
          ? (rawAvail as AvailabilityStatus)
          : 'Available immediately';
        const rawVer = getVal(cells, 'verificationStatus');
        const ver: VerificationStatus = VERIFICATION_OPTIONS.includes(rawVer as VerificationStatus)
          ? (rawVer as VerificationStatus)
          : 'Unverified';
        const feat = ['true', 'yes', '1'].includes(getVal(cells, 'isFeatured').toLowerCase());
        const cPhone = getVal(cells, 'phone');
        const cWa = getVal(cells, 'whatsapp') || cPhone;

        const errs: string[] = [];
        if (dName.length < 2) errs.push('Missing displayName');
        if (!Number.isFinite(rawAge) || rawAge < 18 || rawAge > 80) errs.push('Age must be 18–80');
        if (cSuburb.length < 2) errs.push('Missing suburb');
        if (cPhone.length < 5) errs.push('Missing phone');

        return {
          rowNum: i + 2,
          displayName: dName,
          fullName: fName,
          age: rawAge,
          gender: g,
          city: cCity,
          suburb: cSuburb,
          category: cCat,
          experienceYears: exp,
          preferredSalaryMin: sMin,
          preferredSalaryMax: sMax,
          arrangement: arr,
          accommodation: acc,
          availabilityStatus: avail,
          verificationStatus: ver,
          isFeatured: feat,
          skills: getVal(cells, 'skills'),
          languages: getVal(cells, 'languages') || 'English, Shona',
          qualifications: getVal(cells, 'qualifications'),
          bio: getVal(cells, 'bio'),
          phone: cPhone,
          whatsapp: cWa,
          alternativeContact: getVal(cells, 'alternativeContact'),
          residentialAddress: getVal(cells, 'residentialAddress'),
          nationalIdMasked: getVal(cells, 'nationalIdMasked'),
          maritalStatus: getVal(cells, 'maritalStatus'),
          previousEmployer: getVal(cells, 'previousEmployer'),
          referencesText: getVal(cells, 'referencesText'),
          documentsSummary: getVal(cells, 'documentsSummary'),
          error: errs.length > 0 ? errs.join(', ') : undefined,
        };
      });

      setCsvRows(parsed);
    } catch {
      setError('Could not read the CSV file.');
    } finally {
      if (csvInputRef.current) csvInputRef.current.value = '';
    }
  };

  const validCsvRows = csvRows.filter((r) => !r.error);

  const handleImportCsv = async () => {
    if (!firebaseUser || validCsvRows.length === 0) return;
    setCsvImporting(true);
    setError('');
    setSuccessMsg('');
    let imported = 0;
    try {
      for (const row of validCsvRows) {
        setCsvProgress(`Uploading ${imported + 1} of ${validCsvRows.length}...`);
        const empRef = doc(collection(db, 'employees'));
        const code = formatCode('ZMC-EMP');
        await setDoc(empRef, {
          ownerUid: firebaseUser.uid,
          employeeCode: code,
          displayName: row.displayName.slice(0, 80),
          age: row.age,
          gender: row.gender,
          city: row.city.slice(0, 80),
          suburb: row.suburb.slice(0, 80),
          category: row.category.slice(0, 80),
          experienceYears: row.experienceYears,
          preferredSalaryMin: row.preferredSalaryMin,
          preferredSalaryMax: row.preferredSalaryMax,
          arrangement: row.arrangement.slice(0, 60),
          accommodation: row.accommodation.slice(0, 60),
          availabilityStatus: row.availabilityStatus,
          skills: row.skills.slice(0, 400),
          languages: row.languages.slice(0, 200),
          qualifications: row.qualifications.slice(0, 300),
          bio: row.bio.slice(0, 800),
          photoUrl: '',
          verificationStatus: row.verificationStatus,
          isFeatured: row.isFeatured,
          ratingAvg: 0,
          reviewCount: 0,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        await setDoc(doc(db, 'employeeContacts', empRef.id), {
          ownerUid: firebaseUser.uid,
          employeeCode: code,
          fullName: row.fullName.slice(0, 120),
          phone: row.phone.slice(0, 40),
          whatsapp: row.whatsapp.slice(0, 40),
          alternativeContact: row.alternativeContact.slice(0, 60),
          residentialAddress: row.residentialAddress.slice(0, 240),
          nationalIdMasked: row.nationalIdMasked.slice(0, 40),
          maritalStatus: row.maritalStatus.slice(0, 40),
          previousEmployer: row.previousEmployer.slice(0, 200),
          referencesText: row.referencesText.slice(0, 500),
          documentsSummary: row.documentsSummary.slice(0, 600),
          updatedAt: serverTimestamp(),
        });
        imported += 1;
      }

      await addDoc(collection(db, 'auditLogs'), {
        changedByUid: firebaseUser.uid,
        changedByEmail: firebaseUser.email || 'admin',
        action: 'Bulk CSV employee import',
        settingKey: `${imported} profiles`,
        oldValue: 'CSV upload',
        newValue: `Imported ${imported} employee profiles`.slice(0, 240),
        createdAt: serverTimestamp(),
      });

      setCsvProgress('');
      setSuccessMsg(`Imported ${imported} employee profile${imported === 1 ? '' : 's'} successfully.`);
      setCsvRows([]);
      await onSaved();
    } catch (err) {
      setCsvProgress('');
      const msg = err instanceof Error ? err.message : 'Check permissions or row formatting.';
      setError(`Stopped after ${imported} uploads. ${msg}`);
    } finally {
      setCsvImporting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
    >
      <div className="flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-xl border border-zmc-line bg-zmc-surface shadow-2xl">
        {/* Header */}
        <div className="flex items-start justify-between border-b border-zmc-line px-6 py-4">
          <div>
            <h2 className="font-display text-xl font-bold text-zmc-ink flex items-center gap-2">
              <UserPlus className="h-5 w-5 text-zmc-orange" />
              {isEditing ? `Edit Profile · ${editingEmployee?.employeeCode}` : 'Upload Employee Profile'}
            </h2>
            <p className="mt-0.5 text-xs text-zmc-ink-muted">
              Public profile details publish to the directory. Contact numbers, IDs, and references
              stay isolated in protected storage.
            </p>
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

        {/* Mode Switcher (only for new uploads) */}
        {!isEditing && (
          <div className="flex gap-2 border-b border-zmc-line bg-zmc-canvas px-6 py-2.5">
            <button
              type="button"
              onClick={() => {
                setMode('single');
                setError('');
              }}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                mode === 'single'
                  ? 'bg-zmc-ink text-white'
                  : 'border border-zmc-line bg-zmc-surface text-zmc-ink-secondary'
              }`}
            >
              <Upload className="h-3.5 w-3.5" />
              Single Profile
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('csv');
                setError('');
              }}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                mode === 'csv'
                  ? 'bg-zmc-ink text-white'
                  : 'border border-zmc-line bg-zmc-surface text-zmc-ink-secondary'
              }`}
            >
              <FileSpreadsheet className="h-3.5 w-3.5" />
              Bulk CSV Import
            </button>
          </div>
        )}

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-6 py-5">
          {error && (
            <div className="mb-4 flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}
          {successMsg && (
            <div className="mb-4 flex items-start gap-2 rounded-lg border border-zmc-green/30 bg-zmc-green-soft px-3.5 py-2.5 text-xs text-zmc-green font-semibold">
              <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{successMsg}</span>
            </div>
          )}

          {mode === 'single' ? (
            <form id="admin-employee-form" onSubmit={handleSubmitSingle} className="space-y-6">
              {/* Photo Upload + Code */}
              <div className="flex flex-col gap-4 rounded-xl border border-zmc-line bg-zmc-canvas p-4 sm:flex-row sm:items-center">
                <div className="relative h-24 w-24 shrink-0 overflow-hidden rounded-xl border border-zmc-line bg-zmc-surface flex items-center justify-center">
                  {photoUrl ? (
                    <img
                      src={photoUrl}
                      alt="Candidate preview"
                      className="h-full w-full object-cover object-top"
                    />
                  ) : (
                    <ImagePlus className="h-8 w-8 text-zmc-ink-muted" />
                  )}
                </div>
                <div className="flex-1 space-y-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      onChange={handlePhotoFile}
                      className="hidden"
                    />
                    <button
                      type="button"
                      disabled={photoBusy}
                      onClick={() => fileInputRef.current?.click()}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-zmc-orange px-3 py-1.5 text-xs font-semibold text-white hover:bg-zmc-orange-hover disabled:opacity-60 cursor-pointer"
                    >
                      <Upload className="h-3.5 w-3.5" />
                      {photoBusy ? 'Processing...' : 'Upload Photo'}
                    </button>
                    {photoUrl && (
                      <button
                        type="button"
                        onClick={() => setPhotoUrl('')}
                        className="inline-flex items-center gap-1 rounded-lg border border-zmc-line bg-zmc-surface px-2.5 py-1.5 text-xs font-semibold text-red-600 cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Remove
                      </button>
                    )}
                    <span className="text-[11px] text-zmc-ink-muted">
                      JPG, PNG or WebP (auto-compressed)
                    </span>
                  </div>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    <div>
                      <label className="block text-[11px] font-medium text-zmc-ink-muted">
                        Or paste HTTPS photo URL
                      </label>
                      <input
                        type="text"
                        value={photoUrl.startsWith('data:') ? '' : photoUrl}
                        onChange={(e) => setPhotoUrl(e.target.value)}
                        placeholder="https://..."
                        className="mt-0.5 w-full rounded-lg border border-zmc-line bg-zmc-surface px-2.5 py-1.5 text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-zmc-ink-muted">
                        Candidate Code
                      </label>
                      <input
                        type="text"
                        required
                        value={employeeCode}
                        onChange={(e) => setEmployeeCode(e.target.value)}
                        className="mt-0.5 w-full rounded-lg border border-zmc-line bg-zmc-surface px-2.5 py-1.5 font-mono text-xs"
                      />
                    </div>
                  </div>
                </div>
              </div>

              {/* Public Profile Fields */}
              <section className="space-y-3">
                <h3 className="font-display text-sm font-bold text-zmc-ink border-b border-zmc-line pb-1.5">
                  Public Directory Profile
                </h3>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold text-zmc-ink">
                      Display Name *
                    </label>
                    <input
                      required
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      placeholder="e.g. Rudo Moyo"
                      className="mt-1 w-full rounded-lg border border-zmc-line bg-zmc-surface px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-zmc-ink">Age (18–80) *</label>
                    <input
                      required
                      type="number"
                      min={18}
                      max={80}
                      value={age}
                      onChange={(e) => setAge(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-zmc-line bg-zmc-surface px-3 py-2 text-sm"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div>
                    <label className="block text-xs font-semibold text-zmc-ink">Category *</label>
                    <select
                      value={category}
                      onChange={(e) => setCategory(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-zmc-line bg-zmc-surface px-3 py-2 text-sm"
                    >
                      {domesticCats.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-zmc-ink">City *</label>
                    <select
                      value={city}
                      onChange={(e) => setCity(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-zmc-line bg-zmc-surface px-3 py-2 text-sm"
                    >
                      {ZIMBABWE_CITIES.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-zmc-ink">Suburb *</label>
                    <input
                      required
                      value={suburb}
                      onChange={(e) => setSuburb(e.target.value)}
                      placeholder="e.g. Avondale"
                      className="mt-1 w-full rounded-lg border border-zmc-line bg-zmc-surface px-3 py-2 text-sm"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  <div>
                    <label className="block text-xs font-semibold text-zmc-ink">Gender</label>
                    <select
                      value={gender}
                      onChange={(e) => setGender(e.target.value as 'Female' | 'Male' | 'Other')}
                      className="mt-1 w-full rounded-lg border border-zmc-line bg-zmc-surface px-3 py-2 text-sm"
                    >
                      <option value="Female">Female</option>
                      <option value="Male">Male</option>
                      <option value="Other">Other</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-zmc-ink">
                      Experience (yrs)
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={60}
                      value={experienceYears}
                      onChange={(e) => setExperienceYears(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-zmc-line bg-zmc-surface px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-zmc-ink">Min Salary ($)</label>
                    <input
                      type="number"
                      min={0}
                      max={20000}
                      value={preferredSalaryMin}
                      onChange={(e) => setPreferredSalaryMin(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-zmc-line bg-zmc-surface px-3 py-2 font-mono text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-zmc-ink">Max Salary ($)</label>
                    <input
                      type="number"
                      min={0}
                      max={20000}
                      value={preferredSalaryMax}
                      onChange={(e) => setPreferredSalaryMax(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-zmc-line bg-zmc-surface px-3 py-2 font-mono text-sm"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div>
                    <label className="block text-xs font-semibold text-zmc-ink">Arrangement</label>
                    <select
                      value={arrangement}
                      onChange={(e) => setArrangement(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-zmc-line bg-zmc-surface px-3 py-2 text-sm"
                    >
                      {EMPLOYMENT_TYPES.map((t) => (
                        <option key={t} value={t}>
                          {t}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-zmc-ink">Accommodation</label>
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
                    <label className="block text-xs font-semibold text-zmc-ink">Availability</label>
                    <select
                      value={availabilityStatus}
                      onChange={(e) =>
                        setAvailabilityStatus(e.target.value as AvailabilityStatus)
                      }
                      className="mt-1 w-full rounded-lg border border-zmc-line bg-zmc-surface px-3 py-2 text-sm"
                    >
                      {AVAILABILITY_STATUSES.map((s) => (
                        <option key={s} value={s}>
                          {s}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="block text-xs font-semibold text-zmc-ink">Languages</label>
                    <input
                      value={languages}
                      onChange={(e) => setLanguages(e.target.value)}
                      placeholder="English, Shona, Ndebele"
                      className="mt-1 w-full rounded-lg border border-zmc-line bg-zmc-surface px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-zmc-ink">Skills</label>
                    <input
                      value={skills}
                      onChange={(e) => setSkills(e.target.value)}
                      placeholder="Cleaning, childcare, cooking, elderly care..."
                      className="mt-1 w-full rounded-lg border border-zmc-line bg-zmc-surface px-3 py-2 text-sm"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div>
                    <label className="block text-xs font-semibold text-zmc-ink">
                      Qualifications
                    </label>
                    <input
                      value={qualifications}
                      onChange={(e) => setQualifications(e.target.value)}
                      placeholder="e.g. Nurse Aide Cert"
                      className="mt-1 w-full rounded-lg border border-zmc-line bg-zmc-surface px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-zmc-ink">
                      Earliest Start Date
                    </label>
                    <input
                      type="date"
                      value={earliestStartDate}
                      onChange={(e) => setEarliestStartDate(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-zmc-line bg-zmc-surface px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-zmc-ink">
                      Preferred Off Days
                    </label>
                    <input
                      value={preferredOffDays}
                      onChange={(e) => setPreferredOffDays(e.target.value)}
                      placeholder="e.g. Sundays"
                      className="mt-1 w-full rounded-lg border border-zmc-line bg-zmc-surface px-3 py-2 text-sm"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-zmc-ink">Profile Bio</label>
                  <textarea
                    rows={3}
                    value={bio}
                    onChange={(e) => setBio(e.target.value)}
                    placeholder="Summary of experience, work ethic, and ideal household..."
                    className="mt-1 w-full rounded-lg border border-zmc-line bg-zmc-surface p-3 text-sm"
                  />
                </div>

                {/* Admin Badge Controls */}
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="block text-xs font-semibold text-zmc-ink">
                      Verification Badge
                    </label>
                    <select
                      value={verificationStatus}
                      onChange={(e) =>
                        setVerificationStatus(e.target.value as VerificationStatus)
                      }
                      className="mt-1 w-full rounded-lg border border-zmc-line bg-zmc-surface px-3 py-2 text-sm"
                    >
                      {VERIFICATION_OPTIONS.map((v) => (
                        <option key={v} value={v}>
                          {v}
                        </option>
                      ))}
                    </select>
                  </div>
                  <label className="flex items-center justify-between rounded-lg border border-zmc-line bg-zmc-canvas px-3.5 py-2.5 text-xs cursor-pointer">
                    <div>
                      <div className="font-semibold text-zmc-ink">Feature on Homepage</div>
                      <div className="text-zmc-ink-muted">Boosts visibility in directory</div>
                    </div>
                    <input
                      type="checkbox"
                      checked={isFeatured}
                      onChange={(e) => setIsFeatured(e.target.checked)}
                      className="h-4 w-4 accent-zmc-orange"
                    />
                  </label>
                </div>
              </section>

              {/* Protected Private Contact Fields */}
              <section className="rounded-xl border border-zmc-green/30 bg-zmc-green-soft/30 p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="font-display text-sm font-bold text-zmc-ink flex items-center gap-1.5">
                    <ShieldCheck className="h-4 w-4 text-zmc-green" />
                    Protected Contact &amp; Vetting Record (Private)
                  </h3>
                  {loadingContact && (
                    <span className="text-[11px] text-zmc-ink-muted">Loading existing...</span>
                  )}
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div>
                    <label className="block text-xs font-semibold text-zmc-ink">
                      Full Legal Name *
                    </label>
                    <input
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="Same as display name if omitted"
                      className="mt-1 w-full rounded-lg border border-zmc-line bg-zmc-surface px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-zmc-ink">
                      Phone Number *
                    </label>
                    <input
                      required
                      type="tel"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="0772 000 000"
                      className="mt-1 w-full rounded-lg border border-zmc-line bg-zmc-surface px-3 py-2 font-mono text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-zmc-ink">
                      WhatsApp Number *
                    </label>
                    <input
                      type="tel"
                      value={whatsapp}
                      onChange={(e) => setWhatsapp(e.target.value)}
                      placeholder="Defaults to phone"
                      className="mt-1 w-full rounded-lg border border-zmc-line bg-zmc-surface px-3 py-2 font-mono text-sm"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div>
                    <label className="block text-xs font-semibold text-zmc-ink">
                      Alternative / Next of Kin
                    </label>
                    <input
                      value={alternativeContact}
                      onChange={(e) => setAlternativeContact(e.target.value)}
                      placeholder="Phone & relationship"
                      className="mt-1 w-full rounded-lg border border-zmc-line bg-zmc-surface px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-zmc-ink">
                      National ID (Masked)
                    </label>
                    <input
                      value={nationalIdMasked}
                      onChange={(e) => setNationalIdMasked(e.target.value)}
                      placeholder="63-XXXX45A63"
                      className="mt-1 w-full rounded-lg border border-zmc-line bg-zmc-surface px-3 py-2 font-mono text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-zmc-ink">
                      Marital Status
                    </label>
                    <input
                      value={maritalStatus}
                      onChange={(e) => setMaritalStatus(e.target.value)}
                      placeholder="Single / Married"
                      className="mt-1 w-full rounded-lg border border-zmc-line bg-zmc-surface px-3 py-2 text-sm"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="block text-xs font-semibold text-zmc-ink">
                      Residential Address
                    </label>
                    <input
                      value={residentialAddress}
                      onChange={(e) => setResidentialAddress(e.target.value)}
                      placeholder="House #, street, suburb"
                      className="mt-1 w-full rounded-lg border border-zmc-line bg-zmc-surface px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-zmc-ink">
                      Previous Employer
                    </label>
                    <input
                      value={previousEmployer}
                      onChange={(e) => setPreviousEmployer(e.target.value)}
                      placeholder="Household / lodge & duration"
                      className="mt-1 w-full rounded-lg border border-zmc-line bg-zmc-surface px-3 py-2 text-sm"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="block text-xs font-semibold text-zmc-ink">References</label>
                    <textarea
                      rows={2}
                      value={referencesText}
                      onChange={(e) => setReferencesText(e.target.value)}
                      placeholder="Name, phone number, years worked..."
                      className="mt-1 w-full rounded-lg border border-zmc-line bg-zmc-surface p-2.5 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-zmc-ink">
                      Documents Summary
                    </label>
                    <textarea
                      rows={2}
                      value={documentsSummary}
                      onChange={(e) => setDocumentsSummary(e.target.value)}
                      placeholder="ID verified, police clearance, certificates..."
                      className="mt-1 w-full rounded-lg border border-zmc-line bg-zmc-surface p-2.5 text-sm"
                    />
                  </div>
                </div>
              </section>
            </form>
          ) : (
            <div className="space-y-4">
              <div className="rounded-xl border border-dashed border-zmc-line bg-zmc-canvas p-6 text-center space-y-3">
                <FileSpreadsheet className="mx-auto h-9 w-9 text-zmc-green" />
                <div>
                  <h3 className="font-display text-base font-bold text-zmc-ink">
                    Bulk Upload Candidates from CSV
                  </h3>
                  <p className="mt-1 text-xs text-zmc-ink-muted max-w-md mx-auto">
                    Download our spreadsheet template, fill in candidate details and private phone
                    numbers, then upload the CSV to publish all valid profiles at once.
                  </p>
                </div>
                <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={handleDownloadCsvTemplate}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-zmc-line bg-zmc-surface px-4 py-2 text-xs font-semibold text-zmc-ink hover:border-zmc-orange cursor-pointer"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Download Template CSV
                  </button>
                  <input
                    ref={csvInputRef}
                    type="file"
                    accept=".csv,text/csv"
                    onChange={handleCsvSelected}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => csvInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-zmc-orange px-4 py-2 text-xs font-semibold text-white hover:bg-zmc-orange-hover cursor-pointer"
                  >
                    <Upload className="h-3.5 w-3.5" />
                    Choose CSV File
                  </button>
                </div>
              </div>

              {csvRows.length > 0 && (
                <div className="rounded-xl border border-zmc-line overflow-hidden">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zmc-line bg-zmc-canvas px-4 py-2.5 text-xs">
                    <span className="font-semibold text-zmc-ink">
                      Preview: {csvRows.length} rows ({validCsvRows.length} ready,{' '}
                      {csvRows.length - validCsvRows.length} with errors)
                    </span>
                    {csvProgress && (
                      <span className="font-mono text-zmc-orange font-semibold">{csvProgress}</span>
                    )}
                  </div>
                  <div className="max-h-64 overflow-x-auto overflow-y-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="border-b border-zmc-line bg-zmc-surface text-zmc-ink-muted">
                        <tr>
                          <th className="px-3 py-2">Row</th>
                          <th className="px-3 py-2">Name</th>
                          <th className="px-3 py-2">Role / Area</th>
                          <th className="px-3 py-2">Phone (Private)</th>
                          <th className="px-3 py-2">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-zmc-line">
                        {csvRows.map((row) => (
                          <tr key={row.rowNum} className={row.error ? 'bg-red-50/60' : ''}>
                            <td className="px-3 py-2 font-mono">{row.rowNum}</td>
                            <td className="px-3 py-2 font-semibold text-zmc-ink">
                              {row.displayName || '—'} ({Number.isFinite(row.age) ? row.age : '—'})
                            </td>
                            <td className="px-3 py-2">
                              {row.category} · {row.city} – {row.suburb}
                            </td>
                            <td className="px-3 py-2 font-mono">{row.phone || '—'}</td>
                            <td className="px-3 py-2">
                              {row.error ? (
                                <span className="text-red-700 font-medium">{row.error}</span>
                              ) : (
                                <span className="text-zmc-green font-semibold">Ready</span>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-2 border-t border-zmc-line bg-zmc-canvas px-6 py-3.5">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-zmc-line bg-zmc-surface px-4 py-2 text-xs font-semibold text-zmc-ink hover:bg-zmc-canvas cursor-pointer"
          >
            Close
          </button>
          {mode === 'single' ? (
            <button
              type="submit"
              form="admin-employee-form"
              disabled={saving || photoBusy}
              className="rounded-lg bg-zmc-orange px-5 py-2 text-xs font-semibold text-white hover:bg-zmc-orange-hover disabled:opacity-60 cursor-pointer"
            >
              {saving
                ? 'Saving...'
                : isEditing
                  ? 'Save Changes'
                  : 'Upload & Publish Profile'}
            </button>
          ) : (
            <button
              type="button"
              disabled={csvImporting || validCsvRows.length === 0}
              onClick={() => void handleImportCsv()}
              className="rounded-lg bg-zmc-green px-5 py-2 text-xs font-semibold text-white hover:bg-zmc-green-hover disabled:opacity-60 cursor-pointer"
            >
              {csvImporting
                ? csvProgress || 'Importing...'
                : `Import ${validCsvRows.length} Valid Profile${validCsvRows.length === 1 ? '' : 's'}`}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
