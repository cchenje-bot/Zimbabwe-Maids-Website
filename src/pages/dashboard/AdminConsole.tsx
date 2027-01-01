import {useCallback, useEffect, useMemo, useState, type FormEvent} from 'react';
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
  AlertTriangle,
  BadgeCheck,
  BarChart3,
  BellRing,
  Briefcase,
  CalendarClock,
  DollarSign,
  Download,
  Eye,
  FileText,
  FolderKanban,
  LayoutDashboard,
  Megaphone,
  MessageCircle,
  Pencil,
  Receipt,
  RefreshCw,
  Repeat,
  ShieldCheck,
  Sparkles,
  Star,
  Tag,
  UserPlus,
  Wrench,
  X,
} from 'lucide-react';
import {
  addDoc,
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  Timestamp,
  updateDoc,
} from 'firebase/firestore';
import {db, formatCode, handleFirestoreError, OperationType} from '../../lib/firebase';
import {useAuth} from '../../context/AuthContext';
import {
  buildWhatsAppUrl,
  daysSinceValue,
  DEFAULT_AI_SETTINGS,
  DEFAULT_COMMS_TEMPLATES,
  downloadCsv,
  formatDateValue,
  formatMoney,
  toDateMillis,
} from '../../lib/constants';
import {SeedSampleButton} from '../../components/SeedSampleButton';
import {
  AdminFinanceSection,
  AdminSettingsSection,
  PrintableReceiptModal,
} from './AdminFinanceSettings';
import {
  AdminHomeServicesSection,
  AdminJobsAppsSection,
  AdminReviewsSection,
} from './AdminOperationsPanels';
import {AdminCommsSection, AdminStaffSection} from './AdminStaffCommsPanels';
import {AdminVerificationDrawer} from './AdminVerificationDrawer';
import {AdminEmployeeUploadModal} from './AdminEmployeeUploadModal';
import {AdminPostServiceModal} from './AdminPostServiceModal';
import {AdminAiBriefCard, AdminStatsBoardSection} from './AdminInsightsPanels';
import {
  AdminAiControlsSection,
  AdminCategoriesModerationSection,
  AdminCmsSection,
  AdminMonetisationAdsSection,
} from './AdminGovernancePanels';
import type {
  AdBanner,
  AdminRecord,
  AiSettings,
  Announcement,
  Application,
  CommsTemplates,
  EmployeePublic,
  FollowUp,
  FollowUpStatus,
  Job,
  PaymentGateway,
  Placement,
  Replacement,
  ReplacementStatus,
  ReviewRecord,
  ServiceBooking,
  ServiceProvider,
  TransactionRecord,
  UserAccount,
  VerificationStatus,
} from '../../types/zmc';

type AdminTab =
  | 'overview'
  | 'stats'
  | 'finance'
  | 'users_rbac'
  | 'categories_mod'
  | 'monetisation'
  | 'ai_controls'
  | 'cms_settings'
  | 'alerts'
  | 'employees'
  | 'jobs'
  | 'placements'
  | 'followups'
  | 'replacements'
  | 'services'
  | 'reviews'
  | 'comms';

type DateRange = 'all' | 'today' | '7d' | '30d' | '90d' | 'year';

function fillTemplate(tpl: string, vars: Record<string, string>): string {
  return tpl.replace(/\{\{(\w+)\}\}/g, (_, k: string) => vars[k] ?? '');
}

function getCutoffMs(range: DateRange): number | null {
  const now = new Date();
  if (range === 'all') return null;
  if (range === 'today') {
    return new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  }
  if (range === 'year') {
    return new Date(now.getFullYear(), 0, 1).getTime();
  }
  const days = range === '7d' ? 7 : range === '30d' ? 30 : 90;
  return Date.now() - days * 86400000;
}

export function AdminConsole() {
  const {
    firebaseUser,
    isSuperAdmin,
    isFinanceAdmin,
    isRecruitmentAdmin,
    profile,
    settings,
    categories,
  } = useAuth();
  const [tab, setTab] = useState<AdminTab>('overview');
  const [dateRange, setDateRange] = useState<DateRange>('all');
  const [cmsSubTab, setCmsSubTab] = useState<'cms' | 'pricing'>('cms');
  const [usersRoleFilter, setUsersRoleFilter] = useState('all');

  const [employees, setEmployees] = useState<EmployeePublic[]>([]);
  const [users, setUsers] = useState<UserAccount[]>([]);
  const [jobs, setJobs] = useState<Job[]>([]);
  const [applications, setApplications] = useState<Application[]>([]);
  const [placements, setPlacements] = useState<Placement[]>([]);
  const [followUps, setFollowUps] = useState<FollowUp[]>([]);
  const [replacements, setReplacements] = useState<Replacement[]>([]);
  const [transactions, setTransactions] = useState<TransactionRecord[]>([]);
  const [providers, setProviders] = useState<ServiceProvider[]>([]);
  const [bookings, setBookings] = useState<ServiceBooking[]>([]);
  const [reviews, setReviews] = useState<ReviewRecord[]>([]);
  const [admins, setAdmins] = useState<AdminRecord[]>([]);
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [ads, setAds] = useState<AdBanner[]>([]);
  const [templates, setTemplates] = useState<CommsTemplates>({...DEFAULT_COMMS_TEMPLATES});
  const [aiSettings, setAiSettings] = useState<AiSettings>({...DEFAULT_AI_SETTINGS});
  const [loading, setLoading] = useState(true);

  const [reviewEmployee, setReviewEmployee] = useState<EmployeePublic | null>(null);
  const [uploadModalOpen, setUploadModalOpen] = useState(false);
  const [postServiceModalOpen, setPostServiceModalOpen] = useState(false);
  const [editingEmployee, setEditingEmployee] = useState<EmployeePublic | null>(null);
  const [payModalPlacement, setPayModalPlacement] = useState<Placement | null>(null);
  const [payMode, setPayMode] = useState<'payment' | 'waiver'>('payment');
  const [payAmount, setPayAmount] = useState(0);
  const [payGateway, setPayGateway] = useState<PaymentGateway>('EcoCash');
  const [payRef, setPayRef] = useState('');
  const [payNote, setPayNote] = useState('');
  const [payBusy, setPayBusy] = useState(false);
  const [receiptTx, setReceiptTx] = useState<TransactionRecord | null>(null);

  const loadAll = useCallback(async () => {
    setLoading(true);
    const safeGetDocs = async (col: string, maxCount = 150) => {
      try {
        return await getDocs(query(collection(db, col), limit(maxCount)));
      } catch {
        return null;
      }
    };

    try {
      const [
        empS,
        usrS,
        jobS,
        appS,
        plcS,
        fupS,
        repS,
        txS,
        prvS,
        bkgS,
        revS,
        admS,
        annS,
        adS,
      ] = await Promise.all([
        safeGetDocs('employees', 150),
        safeGetDocs('users', 150),
        safeGetDocs('jobs', 150),
        safeGetDocs('applications', 200),
        safeGetDocs('placements', 150),
        safeGetDocs('followUps', 150),
        safeGetDocs('replacements', 150),
        safeGetDocs('transactions', 250),
        safeGetDocs('serviceProviders', 100),
        safeGetDocs('serviceBookings', 150),
        safeGetDocs('reviews', 150),
        safeGetDocs('admins', 50),
        safeGetDocs('announcements', 50),
        safeGetDocs('ads', 50),
      ]);

      if (empS) setEmployees(empS.docs.map((d) => ({id: d.id, ...d.data()}) as EmployeePublic));
      if (usrS) setUsers(usrS.docs.map((d) => d.data() as UserAccount));
      if (jobS) setJobs(jobS.docs.map((d) => ({id: d.id, ...d.data()}) as Job));
      if (appS) setApplications(appS.docs.map((d) => ({id: d.id, ...d.data()}) as Application));
      if (plcS) setPlacements(plcS.docs.map((d) => ({id: d.id, ...d.data()}) as Placement));
      if (fupS) setFollowUps(fupS.docs.map((d) => ({id: d.id, ...d.data()}) as FollowUp));
      if (repS) setReplacements(repS.docs.map((d) => ({id: d.id, ...d.data()}) as Replacement));
      if (txS) setTransactions(txS.docs.map((d) => ({id: d.id, ...d.data()}) as TransactionRecord));
      if (prvS) setProviders(prvS.docs.map((d) => ({id: d.id, ...d.data()}) as ServiceProvider));
      if (bkgS) setBookings(bkgS.docs.map((d) => ({id: d.id, ...d.data()}) as ServiceBooking));
      if (revS) setReviews(revS.docs.map((d) => ({id: d.id, ...d.data()}) as ReviewRecord));
      if (admS) setAdmins(admS.docs.map((d) => d.data() as AdminRecord));
      if (annS) setAnnouncements(annS.docs.map((d) => ({id: d.id, ...d.data()}) as Announcement));
      if (adS) setAds(adS.docs.map((d) => ({id: d.id, ...d.data()}) as AdBanner));

      const [commsSnap, aiSnap] = await Promise.all([
        getDoc(doc(db, 'settings', 'comms')).catch(() => null),
        getDoc(doc(db, 'settings', 'ai')).catch(() => null),
      ]);
      if (commsSnap?.exists()) {
        setTemplates({...DEFAULT_COMMS_TEMPLATES, ...(commsSnap.data() as CommsTemplates)});
      }
      if (aiSnap?.exists()) {
        setAiSettings({...DEFAULT_AI_SETTINGS, ...(aiSnap.data() as AiSettings)});
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  useEffect(() => {
    if (!firebaseUser || !isSuperAdmin) return;
    firebaseUser
      .getIdToken()
      .then((token) =>
        fetch('/api/admin/paynow-config', {headers: {Authorization: `Bearer ${token}`}}),
      )
      .catch(() => {});
  }, [firebaseUser, isSuperAdmin]);

  const cutoffMs = getCutoffMs(dateRange);
  const withinRange = useCallback(
    (val: unknown) => {
      if (cutoffMs === null) return true;
      const ms = toDateMillis(val);
      return ms === null ? true : ms >= cutoffMs;
    },
    [cutoffMs],
  );

  const filteredTx = useMemo(
    () => transactions.filter((t) => withinRange(t.createdAt)),
    [transactions, withinRange],
  );
  const filteredPlacements = useMemo(
    () => placements.filter((p) => withinRange(p.createdAt || p.placementDate)),
    [placements, withinRange],
  );
  const filteredEmployees = useMemo(
    () => employees.filter((e) => withinRange(e.createdAt)),
    [employees, withinRange],
  );

  const outstandingFees = useMemo(
    () => placements.reduce((sum, p) => sum + (Number(p.balance) || 0), 0),
    [placements],
  );

  const totalRevenue = useMemo(
    () =>
      filteredTx
        .filter((t) => t.status === 'paid' && t.category !== 'Refund')
        .reduce((sum, t) => sum + (Number(t.amount) || 0), 0),
    [filteredTx],
  );

  const categoryChartData = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const e of filteredEmployees) {
      counts[e.category] = (counts[e.category] || 0) + 1;
    }
    return Object.entries(counts)
      .map(([name, count]) => ({name, count}))
      .sort((a, b) => b.count - a.count)
      .slice(0, 7);
  }, [filteredEmployees]);

  const revenueByCategoryData = useMemo(() => {
    const totals: Record<string, number> = {};
    for (const t of filteredTx) {
      if (t.status !== 'paid' || t.category === 'Refund') continue;
      totals[t.category] = (totals[t.category] || 0) + Number(t.amount || 0);
    }
    return Object.entries(totals).map(([name, amount]) => ({
      name: name.replace(' subscription', ' Sub').replace('Home services booking', 'Home Svc'),
      amount: Math.round(amount * 100) / 100,
    }));
  }, [filteredTx]);

  // Overdue & Renewal Alert Queues
  const alerts = useMemo(() => {
    const todayIso = new Date().toISOString().slice(0, 10);
    const weekAheadMs = Date.now() + 7 * 86400000;

    const unpaidPlacements = placements.filter(
      (p) => Number(p.balance || 0) > 0 && p.status !== 'Cancelled',
    );
    const overdueFollowUps = followUps.filter(
      (f) => f.status === 'Pending' && f.followUpDate && f.followUpDate <= todayIso,
    );
    const employerRenewals = users.filter((u) => {
      if (u.employerSubStatus !== 'active' && u.employerSubStatus !== 'expired') return false;
      const expMs = toDateMillis(u.employerSubExpiresAt);
      return expMs === null || expMs <= weekAheadMs;
    });
    const employeeRenewals = users.filter((u) => {
      if (u.employeeFeaturedStatus !== 'active' && u.employeeFeaturedStatus !== 'expired')
        return false;
      const expMs = toDateMillis(u.employeeFeaturedExpiresAt);
      return expMs === null || expMs <= weekAheadMs;
    });
    const staleEmployees = employees.filter((e) => {
      const days = daysSinceValue(e.updatedAt);
      return days !== null && days > 30;
    });

    return {
      unpaidPlacements,
      overdueFollowUps,
      employerRenewals,
      employeeRenewals,
      staleEmployees,
      totalCount:
        unpaidPlacements.length +
        overdueFollowUps.length +
        employerRenewals.length +
        employeeRenewals.length,
    };
  }, [placements, followUps, users, employees]);

  const moderationCount = useMemo(
    () =>
      jobs.filter((j) => j.status === 'Pending approval').length +
      reviews.filter((r) => r.status === 'flagged').length +
      providers.filter((p) => !p.verified).length,
    [jobs, reviews, providers],
  );

  const aiMetricsPayload = useMemo(
    () => ({
      dateRange,
      currency: settings.currency,
      totalEmployees: employees.length,
      verifiedEmployees: employees.filter((e) => e.verificationStatus !== 'Unverified').length,
      staleEmployeesOver30Days: alerts.staleEmployees.length,
      totalUsers: users.length,
      activeEmployerSubscriptions: users.filter((u) => u.employerSubStatus === 'active').length,
      activeJobs: jobs.filter((j) => j.status === 'Active').length,
      pendingApprovalJobs: jobs.filter((j) => j.status === 'Pending approval').length,
      totalApplications: applications.length,
      totalPlacements: placements.length,
      verifiedRevenueInRange: totalRevenue,
      outstandingPlacementFees: outstandingFees,
      pendingTransactions: transactions.filter((t) => t.status === 'pending').length,
      overdueFollowUps: alerts.overdueFollowUps.length,
      replacementCases: replacements.length,
      flaggedReviews: reviews.filter((r) => r.status === 'flagged').length,
      activeSponsoredAds: ads.filter((a) => a.active).length,
    }),
    [
      dateRange,
      settings.currency,
      employees,
      users,
      jobs,
      applications,
      placements,
      totalRevenue,
      outstandingFees,
      transactions,
      alerts,
      replacements,
      reviews,
      ads,
    ],
  );

  const primaryNav: {
    id: AdminTab;
    label: string;
    icon: typeof LayoutDashboard;
    show: boolean;
    badge?: number;
  }[] = [
    {id: 'overview', label: 'Overview & AI Brief', icon: LayoutDashboard, show: true},
    {id: 'stats', label: 'Statistics Board', icon: BarChart3, show: true},
    {id: 'finance', label: 'Finance Dashboard', icon: DollarSign, show: isFinanceAdmin},
    {
      id: 'users_rbac',
      label: 'Users & RBAC',
      icon: ShieldCheck,
      show: isRecruitmentAdmin || isFinanceAdmin,
    },
    {
      id: 'categories_mod',
      label: 'Categories & Moderation',
      icon: FolderKanban,
      show: isRecruitmentAdmin,
      badge: moderationCount || undefined,
    },
    {
      id: 'monetisation',
      label: 'Monetisation & Ads',
      icon: Tag,
      show: isFinanceAdmin || isSuperAdmin,
    },
    {id: 'ai_controls', label: 'AI Controls', icon: Sparkles, show: isSuperAdmin},
    {id: 'cms_settings', label: 'All-Pages CMS & Settings', icon: FileText, show: isSuperAdmin},
  ];

  const opsNav: {
    id: AdminTab;
    label: string;
    icon: typeof LayoutDashboard;
    show: boolean;
    badge?: number;
  }[] = [
    {
      id: 'alerts',
      label: 'Overdue & Renewals',
      icon: BellRing,
      show: isRecruitmentAdmin || isFinanceAdmin,
      badge: alerts.totalCount || undefined,
    },
    {
      id: 'employees',
      label: 'Employees & Verify',
      icon: BadgeCheck,
      show: isRecruitmentAdmin,
      badge: alerts.staleEmployees.length || undefined,
    },
    {id: 'jobs', label: 'Jobs & Applications', icon: Briefcase, show: isRecruitmentAdmin},
    {
      id: 'placements',
      label: `Placements (${settings.placementFeePercent}%/${settings.employeePlacementFeePercent ?? 26}%)`,
      icon: Receipt,
      show: isRecruitmentAdmin || isFinanceAdmin,
    },
    {id: 'followups', label: 'Follow-Ups CRM', icon: CalendarClock, show: isRecruitmentAdmin},
    {
      id: 'replacements',
      label: 'Replacements',
      icon: Repeat,
      show: isRecruitmentAdmin || isFinanceAdmin,
    },
    {id: 'services', label: 'Home Services', icon: Wrench, show: isRecruitmentAdmin},
    {id: 'reviews', label: 'Reviews', icon: Star, show: isRecruitmentAdmin},
    {id: 'comms', label: 'Templates & Notices', icon: Megaphone, show: isRecruitmentAdmin},
  ];

  // Create Placement Form state
  const [pEmpName, setPEmpName] = useState('');
  const [pEmployer, setPEmployer] = useState('');
  const [pCategory, setPCategory] = useState('Maids');
  const [pSalary, setPSalary] = useState(200);
  const [pPaid, setPPaid] = useState(0);
  const [pCreditViewFee, setPCreditViewFee] = useState(true);

  const empFeePct = settings.placementFeePercent ?? 30;
  const workerFeePct = settings.employeePlacementFeePercent ?? 26;
  const calculatedFee = Math.round(Number(pSalary || 0) * (empFeePct / 100) * 100) / 100;
  const deductedViewFee = pCreditViewFee ? Math.min(settings.employerSubPrice, calculatedFee) : 0;
  const employeeFeeAmount = Math.round(Number(pSalary || 0) * (workerFeePct / 100) * 100) / 100;

  const handleCreatePlacement = async (e: FormEvent) => {
    e.preventDefault();
    if (!pEmpName.trim() || !pEmployer.trim()) return;
    const totalCredited = Math.round((deductedViewFee + Number(pPaid || 0)) * 100) / 100;
    const balance = Math.max(0, Math.round((calculatedFee - totalCredited) * 100) / 100);
    const guaranteeDate = new Date(Date.now() + settings.guaranteePeriodDays * 86400000)
      .toISOString()
      .slice(0, 10);
    try {
      await addDoc(collection(db, 'placements'), {
        placementCode: formatCode('PLC'),
        employeeName: pEmpName.trim().slice(0, 120),
        employerName: pEmployer.trim().slice(0, 120),
        jobCategory: pCategory,
        placementDate: new Date().toISOString().slice(0, 10),
        startDate: new Date().toISOString().slice(0, 10),
        monthlySalary: Number(pSalary),
        feePercent: Number(empFeePct),
        totalFee: calculatedFee,
        amountPaid: totalCredited,
        balance,
        employerViewFeeDeducted: deductedViewFee,
        employeeFeePercent: Number(workerFeePct),
        employeeFeeAmount,
        guaranteeExpiryDate: guaranteeDate,
        officerName: profile?.displayName || 'ZMC Officer',
        status: balance === 0 ? 'Paid' : totalCredited > 0 ? 'Partially paid' : 'Pending payment',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setPEmpName('');
      setPEmployer('');
      setPPaid(0);
      await loadAll();
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'placements');
    }
  };

  const openPlacementPaymentModal = (plc: Placement) => {
    setPayModalPlacement(plc);
    setPayMode('payment');
    setPayAmount(Number(plc.balance || 0));
    setPayGateway('EcoCash');
    setPayRef('');
    setPayNote('');
  };

  const handleRecordPlacementPayment = async (e: FormEvent) => {
    e.preventDefault();
    if (!payModalPlacement || !firebaseUser || !profile) return;
    const amt = Math.max(0, Number(payAmount || 0));
    if (amt <= 0) return;

    setPayBusy(true);
    try {
      const currentPaid = Number(payModalPlacement.amountPaid || 0);
      const totalFee = Number(payModalPlacement.totalFee || 0);
      const newPaid = Math.min(totalFee, currentPaid + amt);
      const newBalance = Math.max(0, Math.round((totalFee - newPaid) * 100) / 100);
      const newStatus: Placement['status'] =
        newBalance === 0 ? 'Paid' : newPaid > 0 ? 'Partially paid' : 'Pending payment';

      await updateDoc(doc(db, 'placements', payModalPlacement.id), {
        amountPaid: newPaid,
        balance: newBalance,
        status: newStatus,
        updatedAt: serverTimestamp(),
      });

      const txCode = formatCode('TX');
      const receiptNumber = formatCode('RCP');
      const notes =
        payMode === 'waiver'
          ? `Authorized fee waiver/discount for ${payModalPlacement.placementCode}. ${payNote}`.trim()
          : `Placement installment for ${payModalPlacement.placementCode}. ${payNote}`.trim();

      const txPayload = {
        txCode,
        ownerUid: firebaseUser.uid,
        customerName: payModalPlacement.employerName,
        customerId: payModalPlacement.placementCode,
        category: 'Placement fee' as const,
        amount: amt,
        currency: settings.currency || 'USD',
        gateway: payMode === 'waiver' ? ('Cash / Office' as const) : payGateway,
        reference: payMode === 'waiver' ? 'WAIVER' : payRef.trim() || payModalPlacement.placementCode,
        status: 'paid' as const,
        relatedEntityId: payModalPlacement.id,
        receiptNumber,
        recordedBy: profile.email,
        notes: notes.slice(0, 400),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };

      const txRef = await addDoc(collection(db, 'transactions'), txPayload);
      await addDoc(collection(db, 'auditLogs'), {
        changedByUid: firebaseUser.uid,
        changedByEmail: profile.email,
        action:
          payMode === 'waiver'
            ? 'Recorded placement fee waiver'
            : 'Recorded placement part-payment',
        settingKey: payModalPlacement.placementCode,
        oldValue: `balance ${formatMoney(payModalPlacement.balance, settings.currency)}`,
        newValue: `balance ${formatMoney(newBalance, settings.currency)} (${receiptNumber})`,
        createdAt: serverTimestamp(),
      });

      setPayModalPlacement(null);
      setReceiptTx({
        ...txPayload,
        id: txRef.id,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      });
      await loadAll();
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `placements/${payModalPlacement.id}`);
    } finally {
      setPayBusy(false);
    }
  };

  // Follow-up form state
  const [fCode, setFCode] = useState('');
  const [fEmp, setFEmp] = useState('');
  const [fClient, setFClient] = useState('');
  const [fDate, setFDate] = useState(new Date().toISOString().slice(0, 10));
  const [fMethod, setFMethod] = useState<'Phone' | 'WhatsApp' | 'Email' | 'Site Visit'>('WhatsApp');
  const [fFeedback, setFFeedback] = useState('');

  const handleAddFollowUp = async (e: FormEvent) => {
    e.preventDefault();
    if (!fCode.trim() || !fEmp.trim() || !fClient.trim()) return;
    try {
      await addDoc(collection(db, 'followUps'), {
        placementCode: fCode.trim(),
        employeeName: fEmp.trim(),
        employerName: fClient.trim(),
        followUpDate: fDate,
        method: fMethod,
        feedback: fFeedback.slice(0, 600),
        status: 'Pending',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setFCode('');
      setFEmp('');
      setFClient('');
      setFFeedback('');
      await loadAll();
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'followUps');
    }
  };

  // Replacement form state
  const [rCode, setRCode] = useState('');
  const [rEmp, setREmp] = useState('');
  const [rClient, setRClient] = useState('');
  const [rReason, setRReason] = useState('');

  const handleAddReplacement = async (e: FormEvent) => {
    e.preventDefault();
    if (!rCode.trim() || !rEmp.trim() || !rClient.trim() || !rReason.trim()) return;
    try {
      await addDoc(collection(db, 'replacements'), {
        placementCode: rCode.trim(),
        originalEmployeeName: rEmp.trim(),
        employerName: rClient.trim(),
        complaintDate: new Date().toISOString().slice(0, 10),
        reason: rReason.trim().slice(0, 500),
        guaranteePeriodDays: settings.guaranteePeriodDays,
        refundStatus: 'None',
        status: 'New request',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setRCode('');
      setREmp('');
      setRClient('');
      setRReason('');
      await loadAll();
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'replacements');
    }
  };

  const handleVerifyEmployee = async (empId: string, status: VerificationStatus) => {
    try {
      await updateDoc(doc(db, 'employees', empId), {
        verificationStatus: status,
        updatedAt: serverTimestamp(),
      });
      await loadAll();
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `employees/${empId}`);
    }
  };

  const handleToggleFeatured = async (emp: EmployeePublic) => {
    try {
      await updateDoc(doc(db, 'employees', emp.id), {
        isFeatured: !emp.isFeatured,
        updatedAt: serverTimestamp(),
      });
      await loadAll();
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `employees/${emp.id}`);
    }
  };

  const handleActivateEmployerSub = async (targetUid: string) => {
    const expiry = Timestamp.fromDate(
      new Date(Date.now() + (settings.subscriptionDays || 30) * 86400000),
    );
    try {
      await updateDoc(doc(db, 'users', targetUid), {
        employerSubStatus: 'active',
        employerSubExpiresAt: expiry,
        updatedAt: serverTimestamp(),
      });
      await loadAll();
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${targetUid}`);
    }
  };

  const exportPlacementsCsv = () => {
    downloadCsv(
      `zmc-placements-${new Date().toISOString().slice(0, 10)}.csv`,
      placements.map((p) => ({
        placementCode: p.placementCode,
        employeeName: p.employeeName,
        employerName: p.employerName,
        jobCategory: p.jobCategory,
        monthlySalary: p.monthlySalary,
        feePercent: p.feePercent,
        totalFee: p.totalFee,
        amountPaid: p.amountPaid,
        balance: p.balance,
        status: p.status,
        guaranteeExpiryDate: p.guaranteeExpiryDate || '',
      })),
    );
  };

  const exportEmployeesCsv = () => {
    downloadCsv(
      `zmc-employees-${new Date().toISOString().slice(0, 10)}.csv`,
      employees.map((e) => ({
        employeeCode: e.employeeCode,
        displayName: e.displayName,
        category: e.category,
        city: e.city,
        suburb: e.suburb,
        experienceYears: e.experienceYears,
        availabilityStatus: e.availabilityStatus,
        verificationStatus: e.verificationStatus,
        isFeatured: e.isFeatured,
        updatedAt: formatDateValue(e.updatedAt),
      })),
    );
  };

  const filteredUsers = useMemo(
    () => (usersRoleFilter === 'all' ? users : users.filter((u) => u.role === usersRoleFilter)),
    [users, usersRoleFilter],
  );

  const renderNavBtn = (item: {
    id: AdminTab;
    label: string;
    icon: typeof LayoutDashboard;
    badge?: number;
  }) => {
    const Icon = item.icon;
    const active = tab === item.id;
    return (
      <button
        key={item.id}
        type="button"
        onClick={() => setTab(item.id)}
        className={`flex w-full items-center justify-between gap-2 rounded-lg px-3 py-2 text-left text-sm font-medium transition-colors cursor-pointer ${
          active
            ? 'bg-zmc-orange-soft text-zmc-orange font-semibold'
            : 'text-zmc-ink-secondary hover:bg-zmc-canvas'
        }`}
      >
        <span className="flex items-center gap-2.5 min-w-0">
          <Icon className="h-4 w-4 shrink-0" />
          <span className="truncate">{item.label}</span>
        </span>
        {typeof item.badge === 'number' && item.badge > 0 && (
          <span className="font-mono text-[11px] font-bold text-zmc-orange tabular-nums">
            {item.badge}
          </span>
        )}
      </button>
    );
  };

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      {/* Sidebar */}
      <aside className="lg:col-span-3 print:hidden">
        <div className="rounded-xl border border-zmc-line bg-zmc-surface p-4 space-y-4">
          <div className="border-b border-zmc-line pb-3">
            <div className="text-xs font-semibold text-zmc-orange uppercase tracking-wide">
              ZMC Admin Console
            </div>
            <div className="font-display text-lg font-bold text-zmc-ink">
              {profile?.displayName}
            </div>
            <div className="text-xs text-zmc-ink-muted capitalize">
              {profile?.role.replace('_', ' ')}
            </div>
          </div>

          {(isRecruitmentAdmin || isSuperAdmin) && (
            <div className="space-y-2 border-b border-zmc-line pb-3">
              <button
                type="button"
                onClick={() => {
                  setEditingEmployee(null);
                  setUploadModalOpen(true);
                }}
                className="flex w-full items-center justify-center gap-2 rounded-lg bg-zmc-orange px-3 py-2 text-xs font-semibold text-white hover:bg-zmc-orange-hover cursor-pointer"
              >
                <UserPlus className="h-3.5 w-3.5" />
                Post Employee Profile
              </button>
              <button
                type="button"
                onClick={() => setPostServiceModalOpen(true)}
                className="flex w-full items-center justify-center gap-2 rounded-lg border border-zmc-line bg-zmc-surface px-3 py-2 text-xs font-semibold text-zmc-ink hover:border-zmc-green hover:text-zmc-green cursor-pointer"
              >
                <Wrench className="h-3.5 w-3.5" />
                Post Supplier Profile
              </button>
            </div>
          )}

          <nav className="space-y-1">
            <div className="px-2 pb-1 text-[10px] font-bold uppercase tracking-wider text-zmc-ink-muted">
              Command Suite
            </div>
            {primaryNav.filter((n) => n.show).map(renderNavBtn)}
          </nav>

          <nav className="space-y-1 border-t border-zmc-line pt-3">
            <div className="px-2 pb-1 text-[10px] font-bold uppercase tracking-wider text-zmc-ink-muted">
              Operations &amp; CRM
            </div>
            {opsNav.filter((n) => n.show).map(renderNavBtn)}
          </nav>

          <div className="border-t border-zmc-line pt-3">
            <button
              type="button"
              onClick={() => void loadAll()}
              className="flex w-full items-center justify-center gap-2 rounded-lg border border-zmc-line px-3 py-2 text-xs font-semibold text-zmc-ink hover:bg-zmc-canvas cursor-pointer"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              Refresh Live Data
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <div className="lg:col-span-9 space-y-6">
        {tab === 'overview' && (
          <>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h1 className="font-display text-2xl font-bold text-zmc-ink">
                  Overview &amp; AI Brief
                </h1>
                <p className="text-sm text-zmc-ink-muted">
                  Real-time operational snapshot from your Firestore database.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {(isRecruitmentAdmin || isSuperAdmin) && (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingEmployee(null);
                        setUploadModalOpen(true);
                      }}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-zmc-orange px-3 py-2 text-xs font-semibold text-white hover:bg-zmc-orange-hover cursor-pointer"
                    >
                      <UserPlus className="h-3.5 w-3.5" />
                      Post Employee Profile
                    </button>
                    <button
                      type="button"
                      onClick={() => setPostServiceModalOpen(true)}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-zmc-green px-3 py-2 text-xs font-semibold text-white hover:bg-zmc-green-hover cursor-pointer"
                    >
                      <Wrench className="h-3.5 w-3.5" />
                      Post Supplier Profile
                    </button>
                  </>
                )}
                <select
                  value={dateRange}
                  onChange={(e) => setDateRange(e.target.value as DateRange)}
                  aria-label="Filter analytics by date range"
                  className="rounded-lg border border-zmc-line bg-zmc-surface px-3 py-2 text-xs font-semibold text-zmc-ink"
                >
                  <option value="all">All Time</option>
                  <option value="today">Today</option>
                  <option value="7d">Last 7 Days</option>
                  <option value="30d">Last 30 Days</option>
                  <option value="90d">Last 90 Days</option>
                  <option value="year">This Year</option>
                </select>
                <SeedSampleButton onComplete={() => void loadAll()} />
              </div>
            </div>

            <AdminAiBriefCard
              aiSettings={aiSettings}
              metrics={aiMetricsPayload}
              onOpenAiControls={isSuperAdmin ? () => setTab('ai_controls') : undefined}
            />

            <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
              {[
                {label: 'Employees (Period)', value: filteredEmployees.length, accent: 'text-zmc-ink'},
                {
                  label: 'Verified Employees',
                  value: employees.filter((e) => e.verificationStatus !== 'Unverified').length,
                  accent: 'text-zmc-green',
                },
                {label: 'Jobs / Apps', value: `${jobs.length} / ${applications.length}`, accent: 'text-zmc-ink'},
                {
                  label: 'Placements (Period)',
                  value: filteredPlacements.length,
                  accent: 'text-zmc-green',
                },
                {label: 'Registered Accounts', value: users.length, accent: 'text-zmc-ink'},
                {
                  label: 'Open Alerts',
                  value: alerts.totalCount,
                  accent: alerts.totalCount > 0 ? 'text-zmc-orange' : 'text-zmc-green',
                },
                {
                  label: 'Outstanding Fees',
                  value: formatMoney(outstandingFees, settings.currency),
                  accent: 'text-zmc-orange',
                },
                {
                  label: 'Verified Revenue',
                  value: formatMoney(totalRevenue, settings.currency),
                  accent: 'text-zmc-green',
                },
              ].map((stat) => (
                <div key={stat.label} className="rounded-xl border border-zmc-line bg-zmc-surface p-4">
                  <div className="text-xs text-zmc-ink-muted">{stat.label}</div>
                  <div className={`mt-1 font-mono text-2xl font-bold tabular-nums ${stat.accent}`}>
                    {stat.value}
                  </div>
                </div>
              ))}
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={exportPlacementsCsv}
                className="inline-flex items-center gap-1.5 rounded-lg border border-zmc-line bg-zmc-surface px-3 py-1.5 text-xs font-semibold text-zmc-ink hover:border-zmc-orange cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" />
                Export Placements CSV
              </button>
              <button
                type="button"
                onClick={exportEmployeesCsv}
                className="inline-flex items-center gap-1.5 rounded-lg border border-zmc-line bg-zmc-surface px-3 py-1.5 text-xs font-semibold text-zmc-ink hover:border-zmc-orange cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" />
                Export Employees CSV
              </button>
            </div>

            <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
              <div className="rounded-xl border border-zmc-line bg-zmc-surface p-5">
                <h2 className="font-display text-base font-bold text-zmc-ink">
                  Revenue by Category ({settings.currency})
                </h2>
                {revenueByCategoryData.length === 0 ? (
                  <p className="mt-4 text-sm text-zmc-ink-muted">
                    No paid transactions recorded in this period yet.
                  </p>
                ) : (
                  <div className="mt-4 h-56 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={revenueByCategoryData}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                        <XAxis dataKey="name" tick={{fontSize: 11}} />
                        <YAxis tick={{fontSize: 11}} />
                        <Tooltip />
                        <Bar dataKey="amount" fill="#15803d" radius={[4, 4, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                )}
              </div>

              <div className="rounded-xl border border-zmc-line bg-zmc-surface p-5">
                <h2 className="font-display text-base font-bold text-zmc-ink">
                  Employees by Category
                </h2>
                {categoryChartData.length === 0 ? (
                  <p className="mt-4 text-sm text-zmc-ink-muted">
                    No employee listings in this period yet.
                  </p>
                ) : (
                  <div className="mt-4 h-56 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={categoryChartData}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                        <XAxis dataKey="name" tick={{fontSize: 11}} />
                        <YAxis allowDecimals={false} tick={{fontSize: 11}} />
                        <Tooltip />
                        <Bar dataKey="count" fill="#ea580c" radius={[4, 4, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                )}
              </div>
            </div>
          </>
        )}

        {tab === 'stats' && (
          <AdminStatsBoardSection
            employees={employees}
            users={users}
            jobs={jobs}
            applications={applications}
            placements={placements}
            followUps={followUps}
            replacements={replacements}
            transactions={transactions}
            bookings={bookings}
          />
        )}

        {tab === 'finance' && (
          <AdminFinanceSection
            transactions={transactions}
            outstandingPlacementFees={outstandingFees}
            onReload={loadAll}
          />
        )}

        {tab === 'users_rbac' && (
          <div className="space-y-8">
            <div className="rounded-xl border border-zmc-line bg-zmc-surface overflow-x-auto">
              <div className="p-5 border-b border-zmc-line flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="font-display text-xl font-bold text-zmc-ink">
                    Registered Users &amp; Access Subscriptions
                  </h2>
                  <p className="text-xs text-zmc-ink-muted">
                    Manage accounts and grant verified {settings.subscriptionDays}-day contact access.
                  </p>
                </div>
                <select
                  value={usersRoleFilter}
                  onChange={(e) => setUsersRoleFilter(e.target.value)}
                  className="rounded-lg border border-zmc-line bg-zmc-surface px-3 py-1.5 text-xs font-semibold"
                >
                  <option value="all">All Roles ({users.length})</option>
                  <option value="employer">Employers</option>
                  <option value="employee">Employees</option>
                  <option value="service_provider">Service Providers</option>
                  <option value="super_admin">Super Admin</option>
                </select>
              </div>
              <table className="w-full text-left text-sm">
                <thead className="border-b border-zmc-line bg-zmc-canvas text-xs text-zmc-ink-muted">
                  <tr>
                    <th className="px-4 py-3">User</th>
                    <th className="px-4 py-3">Role</th>
                    <th className="px-4 py-3">Employer Access</th>
                    <th className="px-4 py-3">Expires</th>
                    <th className="px-4 py-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zmc-line">
                  {filteredUsers.map((u) => (
                    <tr key={u.uid}>
                      <td className="px-4 py-3">
                        <div className="font-semibold text-zmc-ink">{u.displayName}</div>
                        <div className="text-xs text-zmc-ink-muted">{u.email}</div>
                      </td>
                      <td className="px-4 py-3 text-xs capitalize">{u.role.replace('_', ' ')}</td>
                      <td className="px-4 py-3 text-xs font-semibold capitalize">
                        <span
                          className={
                            u.employerSubStatus === 'active' ? 'text-zmc-green' : 'text-zmc-ink-muted'
                          }
                        >
                          {u.employerSubStatus || 'none'}
                        </span>
                      </td>
                      <td className="px-4 py-3 font-mono text-xs">
                        {formatDateValue(u.employerSubExpiresAt)}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => void handleActivateEmployerSub(u.uid)}
                          className="rounded-md bg-zmc-green px-2.5 py-1 text-xs font-semibold text-white cursor-pointer"
                        >
                          Grant {settings.subscriptionDays}d Access
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {isSuperAdmin && (
              <AdminStaffSection admins={admins} users={users} onReload={loadAll} />
            )}
          </div>
        )}

        {tab === 'categories_mod' && (
          <AdminCategoriesModerationSection
            jobs={jobs}
            reviews={reviews}
            employees={employees}
            providers={providers}
            onReload={loadAll}
            onOpenEmployeeReview={(emp) => setReviewEmployee(emp)}
          />
        )}

        {tab === 'monetisation' && (
          <AdminMonetisationAdsSection
            ads={ads}
            featuredCount={employees.filter((e) => e.isFeatured).length}
            onReload={loadAll}
            onJumpToPricing={() => {
              setCmsSubTab('pricing');
              setTab('cms_settings');
            }}
          />
        )}

        {tab === 'ai_controls' && isSuperAdmin && (
          <AdminAiControlsSection
            aiSettings={aiSettings}
            onSaved={(next) => setAiSettings(next)}
          />
        )}

        {tab === 'cms_settings' && isSuperAdmin && (
          <div className="space-y-5">
            <div className="flex w-fit rounded-lg border border-zmc-line bg-zmc-canvas p-1 text-xs font-semibold">
              <button
                type="button"
                onClick={() => setCmsSubTab('cms')}
                className={`rounded-md px-4 py-1.5 cursor-pointer ${
                  cmsSubTab === 'cms' ? 'bg-zmc-surface text-zmc-ink shadow-xs' : 'text-zmc-ink-muted'
                }`}
              >
                All-Pages CMS
              </button>
              <button
                type="button"
                onClick={() => setCmsSubTab('pricing')}
                className={`rounded-md px-4 py-1.5 cursor-pointer ${
                  cmsSubTab === 'pricing' ? 'bg-zmc-surface text-zmc-ink shadow-xs' : 'text-zmc-ink-muted'
                }`}
              >
                Pricing, Policies &amp; Audit
              </button>
            </div>
            {cmsSubTab === 'cms' ? <AdminCmsSection /> : <AdminSettingsSection />}
          </div>
        )}

        {tab === 'alerts' && (
          <div className="space-y-6">
            <div>
              <h2 className="font-display text-2xl font-bold text-zmc-ink flex items-center gap-2">
                <BellRing className="h-5 w-5 text-zmc-orange" />
                Overdue &amp; Renewal Action Queues
              </h2>
              <p className="text-sm text-zmc-ink-muted">
                Send one-click WhatsApp reminders using your editable templates from Templates &amp;
                Notices.
              </p>
            </div>

            <div className="rounded-xl border border-zmc-line bg-zmc-surface overflow-hidden">
              <div className="border-b border-zmc-line px-5 py-3 flex items-center justify-between">
                <h3 className="font-display text-base font-bold text-zmc-ink">
                  Outstanding Placement Fees ({alerts.unpaidPlacements.length})
                </h3>
                <span className="font-mono text-sm font-bold text-zmc-orange tabular-nums">
                  {formatMoney(outstandingFees, settings.currency)}
                </span>
              </div>
              <div className="divide-y divide-zmc-line">
                {alerts.unpaidPlacements.length === 0 ? (
                  <div className="p-5 text-sm text-zmc-ink-muted">
                    All placement fees are settled.
                  </div>
                ) : (
                  alerts.unpaidPlacements.map((p) => {
                    const msg = fillTemplate(templates.placementBalance, {
                      name: p.employerName,
                      code: p.placementCode,
                      amount: formatMoney(p.balance, settings.currency),
                    });
                    return (
                      <div key={p.id} className="flex flex-wrap items-center justify-between gap-3 p-4 text-sm">
                        <div>
                          <span className="font-mono text-xs text-zmc-ink-muted">
                            {p.placementCode}
                          </span>{' '}
                          <strong>{p.employerName}</strong> — {p.employeeName}
                          <div className="text-xs text-zmc-orange font-mono font-semibold tabular-nums">
                            Balance: {formatMoney(p.balance, settings.currency)} of{' '}
                            {formatMoney(p.totalFee, settings.currency)}
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => openPlacementPaymentModal(p)}
                            className="rounded-lg border border-zmc-line px-3 py-1.5 text-xs font-semibold hover:border-zmc-green cursor-pointer"
                          >
                            Record Payment
                          </button>
                          <a
                            href={buildWhatsAppUrl(undefined, msg)}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1.5 rounded-lg bg-zmc-green px-3 py-1.5 text-xs font-semibold text-white"
                          >
                            <MessageCircle className="h-3.5 w-3.5" />
                            Remind
                          </a>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>

            <div className="rounded-xl border border-zmc-line bg-zmc-surface overflow-hidden">
              <div className="border-b border-zmc-line px-5 py-3 font-display text-base font-bold text-zmc-ink">
                Due / Overdue Follow-Ups ({alerts.overdueFollowUps.length})
              </div>
              <div className="divide-y divide-zmc-line">
                {alerts.overdueFollowUps.length === 0 ? (
                  <div className="p-5 text-sm text-zmc-ink-muted">No overdue follow-ups.</div>
                ) : (
                  alerts.overdueFollowUps.map((f) => {
                    const msg = fillTemplate(templates.followUpCheckIn, {
                      name: f.employerName,
                      code: f.placementCode,
                    });
                    return (
                      <div key={f.id} className="flex flex-wrap items-center justify-between gap-3 p-4 text-sm">
                        <div>
                          <span className="font-mono text-xs text-zmc-ink-muted">
                            {f.placementCode}
                          </span>{' '}
                          <strong>{f.employerName}</strong> / {f.employeeName}
                          <div className="text-xs text-zmc-orange">
                            Due: {f.followUpDate} · {f.method}
                          </div>
                        </div>
                        <a
                          href={buildWhatsAppUrl(undefined, msg)}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1.5 rounded-lg bg-zmc-green px-3 py-1.5 text-xs font-semibold text-white"
                        >
                          <MessageCircle className="h-3.5 w-3.5" />
                          WhatsApp Check-In
                        </a>
                      </div>
                    );
                  })
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
              <div className="rounded-xl border border-zmc-line bg-zmc-surface overflow-hidden">
                <div className="border-b border-zmc-line px-5 py-3 font-display text-base font-bold text-zmc-ink">
                  Expiring Employer Access ({alerts.employerRenewals.length})
                </div>
                <div className="divide-y divide-zmc-line">
                  {alerts.employerRenewals.length === 0 ? (
                    <div className="p-4 text-xs text-zmc-ink-muted">
                      No employer subscriptions expiring within 7 days.
                    </div>
                  ) : (
                    alerts.employerRenewals.map((u) => {
                      const dateStr = formatDateValue(u.employerSubExpiresAt);
                      const msg = fillTemplate(templates.employerRenewal, {
                        name: u.displayName,
                        date: dateStr,
                      });
                      return (
                        <div key={u.uid} className="flex items-center justify-between gap-2 p-4 text-xs">
                          <div>
                            <div className="font-semibold text-zmc-ink">{u.displayName}</div>
                            <div className="text-zmc-ink-muted">
                              {u.employerSubStatus} · Exp: {dateStr}
                            </div>
                          </div>
                          <a
                            href={buildWhatsAppUrl(u.phone, msg)}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 rounded-md bg-zmc-green px-2.5 py-1 font-semibold text-white"
                          >
                            <MessageCircle className="h-3 w-3" />
                            Remind
                          </a>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>

              <div className="rounded-xl border border-zmc-line bg-zmc-surface overflow-hidden">
                <div className="border-b border-zmc-line px-5 py-3 font-display text-base font-bold text-zmc-ink">
                  Expiring Employee Featured ({alerts.employeeRenewals.length})
                </div>
                <div className="divide-y divide-zmc-line">
                  {alerts.employeeRenewals.length === 0 ? (
                    <div className="p-4 text-xs text-zmc-ink-muted">
                      No featured employee subscriptions expiring within 7 days.
                    </div>
                  ) : (
                    alerts.employeeRenewals.map((u) => {
                      const dateStr = formatDateValue(u.employeeFeaturedExpiresAt);
                      const msg = fillTemplate(templates.employeeRenewal, {
                        name: u.displayName,
                        date: dateStr,
                      });
                      return (
                        <div key={u.uid} className="flex items-center justify-between gap-2 p-4 text-xs">
                          <div>
                            <div className="font-semibold text-zmc-ink">{u.displayName}</div>
                            <div className="text-zmc-ink-muted">
                              {u.employeeFeaturedStatus} · Exp: {dateStr}
                            </div>
                          </div>
                          <a
                            href={buildWhatsAppUrl(u.phone, msg)}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 rounded-md bg-zmc-green px-2.5 py-1 font-semibold text-white"
                          >
                            <MessageCircle className="h-3 w-3" />
                            Remind
                          </a>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            </div>
          </div>
        )}

        {tab === 'employees' && (
          <div className="rounded-xl border border-zmc-line bg-zmc-surface overflow-x-auto">
            <div className="p-5 border-b border-zmc-line flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-xl font-bold text-zmc-ink">
                  Employee Verification &amp; Availability Review
                </h2>
                <p className="text-xs text-zmc-ink-muted">
                  Upload candidate profiles individually or via CSV, inspect protected contacts, or
                  confirm stale profiles.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2.5">
                {alerts.staleEmployees.length > 0 && (
                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-zmc-orange">
                    <AlertTriangle className="h-3.5 w-3.5" />
                    {alerts.staleEmployees.length} stale (&gt;30d)
                  </span>
                )}
                {(isRecruitmentAdmin || isSuperAdmin) && (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingEmployee(null);
                      setUploadModalOpen(true);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-zmc-orange px-3.5 py-2 text-xs font-semibold text-white hover:bg-zmc-orange-hover cursor-pointer"
                  >
                    <UserPlus className="h-3.5 w-3.5" />
                    Post / Upload Employee Profile
                  </button>
                )}
              </div>
            </div>
            <table className="w-full text-left text-sm">
              <thead className="border-b border-zmc-line bg-zmc-canvas text-xs text-zmc-ink-muted">
                <tr>
                  <th className="px-4 py-3">ID / Name</th>
                  <th className="px-4 py-3">Role / Area</th>
                  <th className="px-4 py-3">Availability</th>
                  <th className="px-4 py-3">Verification</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zmc-line">
                {employees.map((e) => {
                  const daysOld = daysSinceValue(e.updatedAt);
                  const stale = daysOld !== null && daysOld > 30;
                  return (
                    <tr key={e.id} className="hover:bg-zmc-canvas/50">
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2.5">
                          {e.photoUrl ? (
                            <img
                              src={e.photoUrl}
                              alt={e.displayName}
                              className="h-9 w-9 shrink-0 rounded-lg border border-zmc-line object-cover object-top"
                            />
                          ) : (
                            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-zmc-line bg-zmc-canvas font-display text-xs font-bold text-zmc-ink-muted">
                              {e.displayName.slice(0, 2).toUpperCase()}
                            </div>
                          )}
                          <div>
                            <div className="font-semibold text-zmc-ink flex items-center gap-1.5">
                              {e.displayName}
                              {stale && (
                                <span
                                  title={`Last updated ${daysOld} days ago`}
                                  className="text-[10px] font-bold text-zmc-orange"
                                >
                                  (STALE {daysOld}d)
                                </span>
                              )}
                            </div>
                            <div className="font-mono text-xs text-zmc-ink-muted">{e.employeeCode}</div>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-xs">
                        {e.category} · {e.city}
                      </td>
                      <td className="px-4 py-3 text-xs text-zmc-green font-medium">
                        {e.availabilityStatus}
                      </td>
                      <td className="px-4 py-3">
                        <select
                          value={e.verificationStatus}
                          onChange={(ev) =>
                            void handleVerifyEmployee(e.id, ev.target.value as VerificationStatus)
                          }
                          className="rounded border border-zmc-line bg-zmc-surface px-2 py-1 text-xs"
                        >
                          {[
                            'Unverified',
                            'Phone Verified',
                            'ID Verified',
                            'Reference Checked',
                            'Documents Verified',
                            'Fully Verified',
                          ].map((s) => (
                            <option key={s} value={s}>
                              {s}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => setReviewEmployee(e)}
                            className="inline-flex items-center gap-1 rounded-md border border-zmc-line px-2 py-1 text-xs font-semibold text-zmc-ink hover:border-zmc-orange cursor-pointer"
                          >
                            <Eye className="h-3 w-3" />
                            Review
                          </button>
                          {(isRecruitmentAdmin || isSuperAdmin) && (
                            <button
                              type="button"
                              onClick={() => {
                                setEditingEmployee(e);
                                setUploadModalOpen(true);
                              }}
                              className="inline-flex items-center gap-1 rounded-md border border-zmc-line px-2 py-1 text-xs font-semibold text-zmc-ink hover:border-zmc-orange cursor-pointer"
                            >
                              <Pencil className="h-3 w-3" />
                              Edit
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => void handleToggleFeatured(e)}
                            className={`rounded-md px-2.5 py-1 text-xs font-semibold cursor-pointer ${
                              e.isFeatured
                                ? 'bg-zmc-orange text-white'
                                : 'border border-zmc-line text-zmc-ink-secondary'
                            }`}
                          >
                            {e.isFeatured ? 'Featured' : 'Promote'}
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {tab === 'jobs' && (
          <AdminJobsAppsSection jobs={jobs} applications={applications} onReload={loadAll} />
        )}

        {tab === 'placements' && (
          <div className="space-y-6">
            <form
              onSubmit={handleCreatePlacement}
              className="rounded-xl border border-zmc-line bg-zmc-surface p-6 space-y-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="font-display text-xl font-bold text-zmc-ink">
                    Record Placement (Employer {empFeePct}% less {formatMoney(settings.employerSubPrice, settings.currency)} · Employee {workerFeePct}%)
                  </h2>
                  <p className="text-xs text-zmc-ink-muted">
                    Employer pays remaining {empFeePct}% balance after hire; employer deducts{' '}
                    {workerFeePct}% from employee’s 1st salary and pays directly to ZMC.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={exportPlacementsCsv}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-zmc-line px-3 py-1.5 text-xs font-semibold hover:border-zmc-orange cursor-pointer"
                >
                  <Download className="h-3.5 w-3.5" />
                  Export CSV
                </button>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <input
                  required
                  value={pEmpName}
                  onChange={(e) => setPEmpName(e.target.value)}
                  placeholder="Employee Name"
                  className="rounded-lg border border-zmc-line bg-zmc-surface px-3 py-2 text-sm"
                />
                <input
                  required
                  value={pEmployer}
                  onChange={(e) => setPEmployer(e.target.value)}
                  placeholder="Employer / Household"
                  className="rounded-lg border border-zmc-line bg-zmc-surface px-3 py-2 text-sm"
                />
                <select
                  value={pCategory}
                  onChange={(e) => setPCategory(e.target.value)}
                  className="rounded-lg border border-zmc-line bg-zmc-surface px-3 py-2 text-sm"
                >
                  {categories.domesticCategories.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
                <input
                  type="number"
                  min={0}
                  value={pSalary}
                  onChange={(e) => setPSalary(Number(e.target.value))}
                  placeholder="Monthly Salary (USD)"
                  className="rounded-lg border border-zmc-line bg-zmc-surface px-3 py-2 font-mono text-sm"
                />
                <input
                  type="number"
                  min={0}
                  value={pPaid}
                  onChange={(e) => setPPaid(Number(e.target.value))}
                  placeholder="Additional Amount Paid Now"
                  className="rounded-lg border border-zmc-line bg-zmc-surface px-3 py-2 font-mono text-sm"
                />
                <label className="flex items-center gap-2 rounded-lg border border-zmc-line bg-zmc-canvas px-3 py-2 text-xs font-medium text-zmc-ink cursor-pointer">
                  <input
                    type="checkbox"
                    checked={pCreditViewFee}
                    onChange={(e) => setPCreditViewFee(e.target.checked)}
                    className="h-4 w-4 accent-zmc-orange"
                  />
                  Deduct {formatMoney(settings.employerSubPrice, settings.currency)} view fee paid
                </label>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 rounded-lg border border-zmc-line bg-zmc-canvas p-3 text-xs">
                <div>
                  <span className="text-zmc-ink-muted block">Employer {empFeePct}% Fee</span>
                  <span className="font-mono font-bold text-zmc-orange tabular-nums">
                    {formatMoney(calculatedFee, settings.currency)}
                  </span>{' '}
                  <span className="text-zmc-ink-muted">
                    (bal {formatMoney(Math.max(0, calculatedFee - deductedViewFee - Number(pPaid || 0)), settings.currency)})
                  </span>
                </div>
                <div>
                  <span className="text-zmc-ink-muted block">
                    Employee {workerFeePct}% (1st salary deduction)
                  </span>
                  <span className="font-mono font-bold text-zmc-green tabular-nums">
                    {formatMoney(employeeFeeAmount, settings.currency)}
                  </span>{' '}
                  <span className="text-zmc-ink-muted">paid direct by employer</span>
                </div>
                <div>
                  <span className="text-zmc-ink-muted block">Total ZMC Placement Value</span>
                  <span className="font-mono font-bold text-zmc-ink tabular-nums">
                    {formatMoney(calculatedFee + employeeFeeAmount, settings.currency)}
                  </span>
                </div>
              </div>
              <button
                type="submit"
                className="rounded-lg bg-zmc-orange px-5 py-2 text-sm font-semibold text-white cursor-pointer"
              >
                Create Placement
              </button>
            </form>

            <div className="overflow-x-auto rounded-xl border border-zmc-line bg-zmc-surface">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-zmc-line bg-zmc-canvas text-xs text-zmc-ink-muted">
                  <tr>
                    <th className="px-4 py-3">Placement</th>
                    <th className="px-4 py-3">Employee / Client</th>
                    <th className="px-4 py-3 text-right">Fee / Paid</th>
                    <th className="px-4 py-3 text-right">Balance</th>
                    <th className="px-4 py-3">Guarantee</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zmc-line">
                  {placements.map((p) => (
                    <tr key={p.id}>
                      <td className="px-4 py-3 font-mono text-xs">{p.placementCode}</td>
                      <td className="px-4 py-3 text-xs">
                        <div className="font-semibold text-zmc-ink">{p.employeeName}</div>
                        <div className="text-zmc-ink-muted">{p.employerName}</div>
                        {Number(p.employeeFeeAmount || 0) > 0 && (
                          <div className="mt-0.5 text-[11px] font-medium text-zmc-ink-secondary">
                            Worker {p.employeeFeePercent ?? (settings.employeePlacementFeePercent ?? 26)}%: {formatMoney(Number(p.employeeFeeAmount || 0), settings.currency)} (1st salary)
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-xs tabular-nums">
                        <div>Emp: {formatMoney(p.totalFee, settings.currency)}</div>
                        <div className="text-zmc-green">
                          Paid: {formatMoney(p.amountPaid, settings.currency)}
                        </div>
                        {Number(p.employerViewFeeDeducted || 0) > 0 && (
                          <div className="text-[11px] font-sans text-zmc-ink-muted">
                            incl. {formatMoney(Number(p.employerViewFeeDeducted || 0), settings.currency)} view credit
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right font-mono font-semibold text-zmc-orange tabular-nums">
                        {formatMoney(p.balance, settings.currency)}
                      </td>
                      <td className="px-4 py-3 font-mono text-xs">{p.guaranteeExpiryDate}</td>
                      <td className="px-4 py-3 text-xs font-semibold text-zmc-green">{p.status}</td>
                      <td className="px-4 py-3 text-right">
                        {Number(p.balance || 0) > 0 && p.status !== 'Cancelled' ? (
                          <button
                            type="button"
                            onClick={() => openPlacementPaymentModal(p)}
                            className="rounded-md bg-zmc-green px-2.5 py-1 text-xs font-semibold text-white cursor-pointer"
                          >
                            Pay / Waive
                          </button>
                        ) : (
                          <span className="text-xs text-zmc-ink-muted">Settled</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {tab === 'followups' && (
          <div className="space-y-6">
            <form
              onSubmit={handleAddFollowUp}
              className="rounded-xl border border-zmc-line bg-zmc-surface p-6 space-y-3"
            >
              <h2 className="font-display text-xl font-bold text-zmc-ink">
                Schedule Post-Placement Follow-Up
              </h2>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <input
                  required
                  value={fCode}
                  onChange={(e) => setFCode(e.target.value)}
                  placeholder="Placement ID (e.g. PLC-101)"
                  className="rounded-lg border border-zmc-line px-3 py-2 font-mono text-sm"
                />
                <input
                  required
                  value={fEmp}
                  onChange={(e) => setFEmp(e.target.value)}
                  placeholder="Employee Name"
                  className="rounded-lg border border-zmc-line px-3 py-2 text-sm"
                />
                <input
                  required
                  value={fClient}
                  onChange={(e) => setFClient(e.target.value)}
                  placeholder="Employer Name"
                  className="rounded-lg border border-zmc-line px-3 py-2 text-sm"
                />
                <input
                  type="date"
                  value={fDate}
                  onChange={(e) => setFDate(e.target.value)}
                  className="rounded-lg border border-zmc-line px-3 py-2 text-sm"
                />
                <select
                  value={fMethod}
                  onChange={(e) => setFMethod(e.target.value as typeof fMethod)}
                  className="rounded-lg border border-zmc-line bg-zmc-surface px-3 py-2 text-sm"
                >
                  <option>WhatsApp</option>
                  <option>Phone</option>
                  <option>Email</option>
                  <option>Site Visit</option>
                </select>
                <button
                  type="submit"
                  className="rounded-lg bg-zmc-green px-4 py-2 text-sm font-semibold text-white cursor-pointer"
                >
                  Save Follow-Up
                </button>
              </div>
              <input
                value={fFeedback}
                onChange={(e) => setFFeedback(e.target.value)}
                placeholder="Notes or feedback..."
                className="w-full rounded-lg border border-zmc-line px-3 py-2 text-sm"
              />
            </form>

            <div className="rounded-xl border border-zmc-line bg-zmc-surface divide-y divide-zmc-line">
              {followUps.map((f) => (
                <div key={f.id} className="flex flex-wrap items-center justify-between gap-2 p-4 text-sm">
                  <div>
                    <span className="font-mono text-xs text-zmc-ink-muted">{f.placementCode}</span>{' '}
                    <strong className="text-zmc-ink">{f.employeeName}</strong> @ {f.employerName}
                    <div className="text-xs text-zmc-ink-muted">
                      {f.followUpDate} · {f.method} {f.feedback ? `— ${f.feedback}` : ''}
                    </div>
                  </div>
                  <select
                    value={f.status}
                    onChange={(ev) => {
                      const status = ev.target.value as FollowUpStatus;
                      void updateDoc(doc(db, 'followUps', f.id), {
                        status,
                        updatedAt: serverTimestamp(),
                      }).then(loadAll);
                    }}
                    className="rounded border border-zmc-line bg-zmc-surface px-2 py-1 text-xs"
                  >
                    {[
                      'Pending',
                      'Completed',
                      'Employer unavailable',
                      'Employee unavailable',
                      'Problem reported',
                      'Escalated',
                      'Resolved',
                    ].map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>
              ))}
            </div>
          </div>
        )}

        {tab === 'replacements' && (
          <div className="space-y-6">
            <form
              onSubmit={handleAddReplacement}
              className="rounded-xl border border-zmc-line bg-zmc-surface p-6 space-y-3"
            >
              <h2 className="font-display text-xl font-bold text-zmc-ink">
                Open Guarantee Replacement Case
              </h2>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <input
                  required
                  value={rCode}
                  onChange={(e) => setRCode(e.target.value)}
                  placeholder="Original Placement ID"
                  className="rounded-lg border border-zmc-line px-3 py-2 font-mono text-sm"
                />
                <input
                  required
                  value={rEmp}
                  onChange={(e) => setREmp(e.target.value)}
                  placeholder="Original Employee"
                  className="rounded-lg border border-zmc-line px-3 py-2 text-sm"
                />
                <input
                  required
                  value={rClient}
                  onChange={(e) => setRClient(e.target.value)}
                  placeholder="Employer Name"
                  className="rounded-lg border border-zmc-line px-3 py-2 text-sm"
                />
              </div>
              <textarea
                required
                rows={2}
                value={rReason}
                onChange={(e) => setRReason(e.target.value)}
                placeholder="Reason for replacement request..."
                className="w-full rounded-lg border border-zmc-line p-2.5 text-sm"
              />
              <button
                type="submit"
                className="rounded-lg bg-zmc-orange px-4 py-2 text-sm font-semibold text-white cursor-pointer"
              >
                Open Replacement Case
              </button>
            </form>

            <div className="rounded-xl border border-zmc-line bg-zmc-surface divide-y divide-zmc-line">
              {replacements.map((r) => (
                <div key={r.id} className="p-4 text-sm flex flex-wrap justify-between gap-2">
                  <div>
                    <span className="font-mono text-xs text-zmc-ink-muted">{r.placementCode}</span>{' '}
                    <strong>{r.originalEmployeeName}</strong> ({r.employerName})
                    <p className="text-xs text-zmc-ink-secondary">{r.reason}</p>
                  </div>
                  <select
                    value={r.status}
                    onChange={(ev) => {
                      const status = ev.target.value as ReplacementStatus;
                      void updateDoc(doc(db, 'replacements', r.id), {
                        status,
                        updatedAt: serverTimestamp(),
                      }).then(loadAll);
                    }}
                    className="rounded border border-zmc-line bg-zmc-surface px-2 py-1 text-xs"
                  >
                    {[
                      'New request',
                      'Under investigation',
                      'Approved',
                      'Candidate search',
                      'Replacement available',
                      'Completed',
                      'Refund requested',
                      'Closed',
                    ].map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>
              ))}
            </div>
          </div>
        )}

        {tab === 'services' && (
          <AdminHomeServicesSection providers={providers} bookings={bookings} onReload={loadAll} />
        )}

        {tab === 'reviews' && <AdminReviewsSection reviews={reviews} onReload={loadAll} />}

        {tab === 'comms' && (
          <AdminCommsSection
            templates={templates}
            announcements={announcements}
            onReload={loadAll}
          />
        )}
      </div>

      {/* Document & Availability Review Drawer */}
      <AdminVerificationDrawer
        employee={reviewEmployee}
        onClose={() => setReviewEmployee(null)}
        onUpdated={loadAll}
        onEdit={
          isRecruitmentAdmin || isSuperAdmin
            ? (emp) => {
                setEditingEmployee(emp);
                setUploadModalOpen(true);
              }
            : undefined
        }
      />

      {/* Upload / Edit Employee Profile Modal */}
      <AdminEmployeeUploadModal
        open={uploadModalOpen}
        editingEmployee={editingEmployee}
        onClose={() => {
          setUploadModalOpen(false);
          setEditingEmployee(null);
        }}
        onSaved={loadAll}
      />
      <AdminPostServiceModal
        open={postServiceModalOpen}
        onClose={() => setPostServiceModalOpen(false)}
        onSaved={loadAll}
      />

      {/* Part-Payment / Waiver Modal */}
      {payModalPlacement && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 print:hidden">
          <form
            onSubmit={handleRecordPlacementPayment}
            className="w-full max-w-md rounded-xl border border-zmc-line bg-zmc-surface p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-start justify-between">
              <div>
                <h3 className="font-display text-lg font-bold text-zmc-ink">
                  Record Payment / Fee Waiver
                </h3>
                <p className="text-xs text-zmc-ink-muted">
                  {payModalPlacement.placementCode} · {payModalPlacement.employerName} (Balance:{' '}
                  {formatMoney(payModalPlacement.balance, settings.currency)})
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPayModalPlacement(null)}
                className="rounded p-1 text-zmc-ink-muted hover:bg-zmc-canvas cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2 text-xs font-semibold">
              <button
                type="button"
                onClick={() => setPayMode('payment')}
                className={`rounded-lg border py-2 cursor-pointer ${
                  payMode === 'payment'
                    ? 'border-zmc-green bg-emerald-50 text-zmc-green'
                    : 'border-zmc-line text-zmc-ink-secondary'
                }`}
              >
                Installment Payment
              </button>
              <button
                type="button"
                onClick={() => setPayMode('waiver')}
                className={`rounded-lg border py-2 cursor-pointer ${
                  payMode === 'waiver'
                    ? 'border-zmc-orange bg-orange-50 text-zmc-orange'
                    : 'border-zmc-line text-zmc-ink-secondary'
                }`}
              >
                Discount / Waiver
              </button>
            </div>

            <div>
              <label className="block text-xs font-semibold text-zmc-ink">
                Amount ({settings.currency})
              </label>
              <input
                type="number"
                required
                min={0.5}
                max={Number(payModalPlacement.balance)}
                step="0.5"
                value={payAmount}
                onChange={(e) => setPayAmount(Number(e.target.value))}
                className="mt-1 w-full rounded-lg border border-zmc-line px-3 py-2 font-mono text-sm"
              />
            </div>

            {payMode === 'payment' && (
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-zmc-ink">Method</label>
                  <select
                    value={payGateway}
                    onChange={(e) => setPayGateway(e.target.value as PaymentGateway)}
                    className="mt-1 w-full rounded-lg border border-zmc-line bg-zmc-surface px-2.5 py-2 text-sm"
                  >
                    <option>EcoCash</option>
                    <option>InnBucks</option>
                    <option>Paynow Zimbabwe</option>
                    <option>Bank Transfer</option>
                    <option>Cash / Office</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-zmc-ink">Reference</label>
                  <input
                    value={payRef}
                    onChange={(e) => setPayRef(e.target.value)}
                    placeholder="TXN / Receipt #"
                    className="mt-1 w-full rounded-lg border border-zmc-line px-2.5 py-2 font-mono text-sm"
                  />
                </div>
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-zmc-ink">Note (Optional)</label>
              <input
                value={payNote}
                onChange={(e) => setPayNote(e.target.value)}
                placeholder={payMode === 'waiver' ? 'Reason for waiver...' : 'Installment note...'}
                className="mt-1 w-full rounded-lg border border-zmc-line px-3 py-2 text-sm"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setPayModalPlacement(null)}
                className="rounded-lg border border-zmc-line px-4 py-2 text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={payBusy}
                className="rounded-lg bg-zmc-green px-4 py-2 text-xs font-semibold text-white disabled:opacity-60 cursor-pointer"
              >
                {payBusy ? 'Saving...' : 'Save & Issue Receipt'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Printable Receipt Modal */}
      <PrintableReceiptModal tx={receiptTx} onClose={() => setReceiptTx(null)} />
    </div>
  );
}
