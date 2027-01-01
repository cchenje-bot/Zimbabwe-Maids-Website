import type {SystemSettings} from '../types/zmc';

export const ZMC_IMAGES = {
  logo: '/assets/aistudio/logo-transparent_d2c4b5e1.png',
  hero: '/src/assets/images/zmc_hero_team_1798811017248.jpg',
  housekeeper: '/src/assets/images/zmc_worker_housekeeper_1798809576289.jpg',
  nanny: '/src/assets/images/zmc_worker_nanny_1798809577010.jpg',
  chef: '/src/assets/images/zmc_worker_chef_1798809577466.jpg',
  gardener: '/src/assets/images/zmc_worker_gardener_1798809579981.jpg',
  homeServices: '/src/assets/images/zmc_home_services_1798809578111.jpg',
};

export const ZIMBABWE_CITIES = [
  'Harare',
  'Bulawayo',
  'Mutare',
  'Gweru',
  'Masvingo',
  'Chitungwiza',
  'Norton',
  'Victoria Falls',
  'Kwekwe',
  'Marondera',
  'Kadoma',
];

export const JOB_CATEGORIES = [
  'Maids',
  'Housekeepers',
  'Nannies',
  'Baby minders',
  'Cooks',
  'Chefs',
  'Gardeners',
  'Nurse aides',
  'Caregivers',
  'Part-time cleaners',
  'Drivers',
  'General hands',
];

export const EMPLOYMENT_TYPES = [
  'Full-time',
  'Part-time',
  'Temporary',
  'Permanent',
  'Contract',
  'Holiday jobs',
  'Once-off assignments',
];

export const ACCOMMODATION_TYPES = [
  'Stay-in / Live-in',
  'Stay-out / Live-out',
  'Day worker',
];

export const AVAILABILITY_STATUSES = [
  'Available immediately',
  'Available from a specified date',
  'Currently employed',
  'Temporarily unavailable',
  'Under placement process',
  'Successfully placed',
] as const;

export const HOME_SERVICE_CATEGORIES = [
  'House cleaning',
  'Deep cleaning',
  'Laundry',
  'Ironing',
  'Gardening',
  'Landscaping',
  'Plumbing',
  'Electrical work',
  'Painting',
  'Carpentry',
  'Pest control',
  'Appliance repairs',
  'Pool maintenance',
  'Carpet cleaning',
  'Home organisation',
];

export const DEFAULT_PRICING: SystemSettings = {
  employeeSubPrice: 5,
  employerSubPrice: 20,
  placementFeePercent: 30,
  employeePlacementFeePercent: 26,
  jobApplicationFee: 2,
  applicationPackagePrice: 5,
  applicationPackageCount: 5,
  homeServiceCommissionPercent: 15,
  homeServiceMinJobFee: 10,
  homeServiceDayPassPrice: 5,
  homeServiceMonthPassPrice: 20,
  jobAdFee: 0,
  subscriptionDays: 30,
  guaranteePeriodDays: 90,
  currency: 'USD',
};

export const ZMC_CONTACT = {
  phone: '+263 785 458 828',
  phoneLocal: '0785 458 828',
  phoneTel: '+263785458828',
  whatsappPrimary: '263785458828',
  whatsappSecondary: '263790399016',
  whatsappSecondaryDisplay: '+263 790 399 016',
  whatsappSecondaryLocal: '0790 399 016',
  whatsapp: '263785458828',
  email: 'info@zimbabwemaidscentre.co.zw',
  address: 'Harare CBD, Zimbabwe (Nationwide Placements)',
  hours: 'Mon – Sat · 08:00 – 17:00 CAT',
};

export function formatMoney(amount: number, currency = 'USD'): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: currency === 'ZiG' ? 'USD' : currency,
    minimumFractionDigits: safe % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(safe);
}

export function calculateHomeServiceFee(
  invoiceAmount: number,
  commissionPercent = 15,
  minJobFee = 10,
): number {
  const safeInvoice = Number.isFinite(invoiceAmount) && invoiceAmount > 0 ? invoiceAmount : 0;
  if (safeInvoice === 0) return minJobFee;
  const pctFee = (safeInvoice * commissionPercent) / 100;
  return Math.max(minJobFee, Math.round(pctFee * 100) / 100);
}

export function formatDateValue(val: unknown): string {
  if (!val) return '—';
  if (typeof val === 'string') return val.slice(0, 10);
  if (typeof val === 'object' && val !== null && 'toDate' in val && typeof (val as {toDate: () => Date}).toDate === 'function') {
    return (val as {toDate: () => Date}).toDate().toISOString().slice(0, 10);
  }
  return '—';
}

export function downloadCsv(filename: string, rows: Record<string, string | number | boolean | null | undefined>[]) {
  if (rows.length === 0) return;
  const headers = Object.keys(rows[0]);
  const escape = (v: unknown) => {
    const str = String(v ?? '');
    return /[",\n]/.test(str) ? `"${str.replace(/"/g, '""')}"` : str;
  };
  const csv = [
    headers.join(','),
    ...rows.map((row) => headers.map((h) => escape(row[h])).join(',')),
  ].join('\n');
  const blob = new Blob([csv], {type: 'text/csv;charset=utf-8;'});
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export const DEFAULT_COMMS_TEMPLATES = {
  employerRenewal:
    'Hello {{name}}, your Zimbabwe Maids Centre Profile Viewing Access expires on {{date}}. Renew ($20 — deducted in full from your 30% placement fee upon hire). Reply or call 0785 458 828.',
  employeeRenewal:
    'Hello {{name}}, friendly reminder from Zimbabwe Maids Centre regarding your $5 non-refundable admin fee. Note that the 26% employee placement fee is deducted by the employer from your first salary and paid directly to ZMC. Reply or call 0785 458 828.',
  placementBalance:
    'Hello {{name}}, friendly reminder regarding Placement {{code}}: outstanding balance is {{amount}}. Kindly settle via EcoCash, InnBucks, Paynow, or Bank Transfer and send your reference to 0785 458 828.',
  interviewInvite:
    'Hello {{name}}, Zimbabwe Maids Centre has shortlisted you for an interview for {{role}}. Please confirm your availability by replying to this message.',
  followUpCheckIn:
    'Hello {{name}}, this is Zimbabwe Maids Centre checking in on Placement {{code}}. Please let us know how everything is going and if you need any assistance.',
};

export function normalizeZimPhone(raw?: string): string {
  if (!raw) return ZMC_CONTACT.whatsappPrimary;
  const digits = raw.replace(/\D/g, '');
  if (!digits) return ZMC_CONTACT.whatsappPrimary;
  if (digits.startsWith('0') && digits.length === 10) return `263${digits.slice(1)}`;
  if (digits.startsWith('263')) return digits;
  return digits;
}

export function buildWhatsAppUrl(phone: string | undefined, message: string): string {
  return `https://wa.me/${normalizeZimPhone(phone)}?text=${encodeURIComponent(message)}`;
}

export function toDateMillis(val: unknown): number | null {
  if (!val) return null;
  if (typeof val === 'string') {
    const ms = Date.parse(val);
    return Number.isFinite(ms) ? ms : null;
  }
  if (
    typeof val === 'object' &&
    val !== null &&
    'toDate' in val &&
    typeof (val as {toDate: () => Date}).toDate === 'function'
  ) {
    return (val as {toDate: () => Date}).toDate().getTime();
  }
  return null;
}

export function daysSinceValue(val: unknown): number | null {
  const ms = toDateMillis(val);
  if (ms === null) return null;
  return Math.max(0, Math.floor((Date.now() - ms) / 86400000));
}

export const DEFAULT_AI_SETTINGS = {
  enabled: true,
  briefEnabled: true,
  screeningAssistEnabled: true,
  copyAssistEnabled: false,
  model: 'gemini-helium' as const,
  tone: 'executive' as const,
  customInstructions: '',
};

export const DEFAULT_CATEGORIES_SETTINGS = {
  domesticCategories: [...JOB_CATEGORIES],
  homeServiceCategories: [...HOME_SERVICE_CATEGORIES],
};

export const DEFAULT_CMS_SETTINGS = {
  heroEyebrow: 'Over 10 Years Serving Zimbabwean Households & Organisations',
  heroHeadline: 'Your Number 1 Online Placement Agency.',
  heroSubheadline:
    'Zimbabwe Maids Centre connects households, lodges, hotels, and companies with screened domestic workers and trusted home service providers across Zimbabwe.',
  howItWorksSubtitle:
    'A transparent digital hiring workflow protecting both employers and domestic workers.',
  aboutHeading: 'Over a decade of trusted domestic placements across Zimbabwe.',
  aboutParagraph1:
    'Founded over 10 years ago, Zimbabwe Maids Centre (ZMC) helps households, corporate offices, hotels, lodges, and organisations hire dependable domestic workers with clear screening standards and ongoing post-placement support.',
  aboutParagraph2:
    'By bringing registration, verification, vacancy matching, billing, follow-ups, and home services into one secure online platform, we eliminate informal guesswork and protect every worker’s personal information behind verified subscription rules.',
  contactAddress: ZMC_CONTACT.address,
  contactEmail: ZMC_CONTACT.email,
  contactHours: ZMC_CONTACT.hours,
  contactWhatsAppNote:
    'Need fast assistance with employer access, EcoCash verification, employee document submission, or a placement replacement? Message our team directly on WhatsApp.',
  footerTagline: 'Your Number 1 Online Placement Agency — Serving Zimbabwe for over 10 years.',
};

export function safeExternalUrl(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '#';
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  if (trimmed.startsWith('/')) return trimmed;
  return `https://${trimmed}`;
}
