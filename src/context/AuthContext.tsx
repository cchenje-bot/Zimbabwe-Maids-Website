import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  doc,
  getDoc,
  serverTimestamp,
  setDoc,
} from 'firebase/firestore';
import {
  auth,
  BOOTSTRAPPED_ADMIN_EMAIL,
  db,
  formatCode,
  googleProvider,
  handleFirestoreError,
  OperationType,
  testConnection,
} from '../lib/firebase';
import {
  DEFAULT_CATEGORIES_SETTINGS,
  DEFAULT_CMS_SETTINGS,
  DEFAULT_PRICING,
} from '../lib/constants';
import type {
  CategoriesSettings,
  CmsSettings,
  SystemSettings,
  UserAccount,
  UserRole,
} from '../types/zmc';

interface AuthContextValue {
  authReady: boolean;
  firebaseUser: User | null;
  profile: UserAccount | null;
  settings: SystemSettings;
  cms: CmsSettings;
  categories: CategoriesSettings;
  isSuperAdmin: boolean;
  isRecruitmentAdmin: boolean;
  isFinanceAdmin: boolean;
  isAnyAdmin: boolean;
  hasActiveEmployerSub: boolean;
  hasActiveEmployeeFeatured: boolean;
  hasActiveServiceContactSub: boolean;
  needsOnboarding: boolean;
  signInWithGoogle: () => Promise<void>;
  completeOnboarding: (data: {
    role: Exclude<UserRole, 'super_admin' | 'recruitment_admin' | 'finance_admin'>;
    displayName: string;
    phone: string;
    city: string;
    suburb: string;
  }) => Promise<void>;
  refreshProfile: () => Promise<void>;
  refreshSettings: () => Promise<void>;
  signOutUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function isFutureTimestamp(ts: unknown): boolean {
  if (!ts || typeof ts !== 'object') return false;
  if ('toDate' in ts && typeof (ts as {toDate: () => Date}).toDate === 'function') {
    return (ts as {toDate: () => Date}).toDate().getTime() > Date.now();
  }
  return false;
}

export function AuthProvider({children}: {children: ReactNode}) {
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserAccount | null>(null);
  const [adminRole, setAdminRole] = useState<
    'super_admin' | 'recruitment_admin' | 'finance_admin' | null
  >(null);
  const [needsOnboarding, setNeedsOnboarding] = useState(false);
  const [settings, setSettings] = useState<SystemSettings>(DEFAULT_PRICING);
  const [cms, setCms] = useState<CmsSettings>(DEFAULT_CMS_SETTINGS);
  const [categories, setCategories] = useState<CategoriesSettings>(DEFAULT_CATEGORIES_SETTINGS);

  const refreshSettings = useCallback(async () => {
    const [pricingRes, cmsRes, catRes] = await Promise.all([
      getDoc(doc(db, 'settings', 'pricing')).catch(() => null),
      getDoc(doc(db, 'settings', 'cms')).catch(() => null),
      getDoc(doc(db, 'settings', 'categories')).catch(() => null),
    ]);
    if (pricingRes?.exists()) {
      setSettings({...DEFAULT_PRICING, ...(pricingRes.data() as Partial<SystemSettings>)});
    }
    if (cmsRes?.exists()) {
      setCms({...DEFAULT_CMS_SETTINGS, ...(cmsRes.data() as Partial<CmsSettings>)});
    }
    if (catRes?.exists()) {
      const data = catRes.data() as Partial<CategoriesSettings>;
      setCategories({
        domesticCategories:
          Array.isArray(data.domesticCategories) && data.domesticCategories.length > 0
            ? data.domesticCategories
            : DEFAULT_CATEGORIES_SETTINGS.domesticCategories,
        homeServiceCategories:
          Array.isArray(data.homeServiceCategories) && data.homeServiceCategories.length > 0
            ? data.homeServiceCategories
            : DEFAULT_CATEGORIES_SETTINGS.homeServiceCategories,
      });
    }
  }, []);

  const loadUserRecords = useCallback(async (user: User) => {
    let detectedAdminRole: 'super_admin' | 'recruitment_admin' | 'finance_admin' | null = null;
    if (
      user.emailVerified &&
      user.email?.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase()
    ) {
      detectedAdminRole = 'super_admin';
    } else {
      try {
        const adminSnap = await getDoc(doc(db, 'admins', user.uid));
        if (adminSnap.exists()) {
          detectedAdminRole = (adminSnap.data().adminRole as typeof detectedAdminRole) ?? null;
        }
      } catch {
        detectedAdminRole = null;
      }
    }
    setAdminRole(detectedAdminRole);

    try {
      const userSnap = await getDoc(doc(db, 'users', user.uid));
      if (userSnap.exists()) {
        setProfile(userSnap.data() as UserAccount);
        setNeedsOnboarding(false);
      } else if (detectedAdminRole === 'super_admin') {
        const newAdminProfile: UserAccount = {
          uid: user.uid,
          email: user.email || BOOTSTRAPPED_ADMIN_EMAIL,
          displayName: user.displayName || 'ZMC Super Administrator',
          role: 'super_admin',
          accountCode: 'ZMC-ADM-0001',
          verified: true,
          employerSubStatus: 'active',
          employeeFeaturedStatus: 'none',
          applicationCredits: 0,
        };
        await setDoc(doc(db, 'users', user.uid), {
          ...newAdminProfile,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        setProfile(newAdminProfile);
        setNeedsOnboarding(false);
      } else {
        setProfile(null);
        setNeedsOnboarding(true);
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, `users/${user.uid}`);
    }
  }, []);

  useEffect(() => {
    void testConnection();
    void refreshSettings();

    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      if (user) {
        await loadUserRecords(user);
      } else {
        setProfile(null);
        setAdminRole(null);
        setNeedsOnboarding(false);
      }
      setAuthReady(true);
    });
    return unsubscribe;
  }, [loadUserRecords, refreshSettings]);

  const signInWithGoogle = useCallback(async () => {
    await signInWithPopup(auth, googleProvider);
  }, []);

  const completeOnboarding = useCallback(
    async (data: {
      role: Exclude<UserRole, 'super_admin' | 'recruitment_admin' | 'finance_admin'>;
      displayName: string;
      phone: string;
      city: string;
      suburb: string;
    }) => {
      const user = auth.currentUser;
      if (!user) throw new Error('Please sign in first.');

      const prefix =
        data.role === 'employer'
          ? 'ZMC-CLI'
          : data.role === 'employee'
            ? 'ZMC-EMP'
            : 'ZMC-PRO';
      const accountCode = formatCode(prefix);

      const docData = {
        uid: user.uid,
        email: user.email || '',
        displayName: data.displayName.trim().slice(0, 120),
        role: data.role,
        accountCode,
        phone: data.phone.trim().slice(0, 40),
        city: data.city.trim().slice(0, 80),
        suburb: data.suburb.trim().slice(0, 80),
        verified: false,
        employerSubStatus: 'none' as const,
        employeeFeaturedStatus: 'none' as const,
        applicationCredits: 0,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };

      try {
        await setDoc(doc(db, 'users', user.uid), docData);
        setProfile(docData as unknown as UserAccount);
        setNeedsOnboarding(false);
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, `users/${user.uid}`);
      }
    },
    [],
  );

  const refreshProfile = useCallback(async () => {
    if (auth.currentUser) {
      await loadUserRecords(auth.currentUser);
    }
  }, [loadUserRecords]);

  const signOutUser = useCallback(async () => {
    await signOut(auth);
  }, []);

  const effectiveRole = adminRole ?? profile?.role ?? null;
  const isSuperAdmin = effectiveRole === 'super_admin';
  const isRecruitmentAdmin = isSuperAdmin || effectiveRole === 'recruitment_admin';
  const isFinanceAdmin = isSuperAdmin || effectiveRole === 'finance_admin';
  const isAnyAdmin = isSuperAdmin || isRecruitmentAdmin || isFinanceAdmin;

  const hasActiveEmployerSub =
    isAnyAdmin ||
    (profile?.employerSubStatus === 'active' &&
      isFutureTimestamp(profile?.employerSubExpiresAt));

  const hasActiveEmployeeFeatured =
    profile?.employeeFeaturedStatus === 'active' &&
    isFutureTimestamp(profile?.employeeFeaturedExpiresAt);

  const hasActiveServiceContactSub =
    isAnyAdmin ||
    (profile?.serviceContactSubStatus === 'active' &&
      isFutureTimestamp(profile?.serviceContactSubExpiresAt));

  return (
    <AuthContext.Provider
      value={{
        authReady,
        firebaseUser,
        profile,
        settings,
        cms,
        categories,
        isSuperAdmin,
        isRecruitmentAdmin,
        isFinanceAdmin,
        isAnyAdmin,
        hasActiveEmployerSub,
        hasActiveEmployeeFeatured,
        hasActiveServiceContactSub,
        needsOnboarding,
        signInWithGoogle,
        completeOnboarding,
        refreshProfile,
        refreshSettings,
        signOutUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
