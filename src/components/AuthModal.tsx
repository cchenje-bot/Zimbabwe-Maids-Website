import {useState, type FormEvent} from 'react';
import {Briefcase, CheckCircle2, Home, Users, X} from 'lucide-react';
import {useAuth} from '../context/AuthContext';
import {ZIMBABWE_CITIES} from '../lib/constants';
import type {UserRole} from '../types/zmc';

interface AuthModalProps {
  open: boolean;
  defaultRole?: Exclude<UserRole, 'super_admin' | 'recruitment_admin' | 'finance_admin'>;
  onClose: () => void;
}

export function AuthModal({open, defaultRole = 'employer', onClose}: AuthModalProps) {
  const {firebaseUser, needsOnboarding, signInWithGoogle, completeOnboarding} = useAuth();
  const [role, setRole] = useState<
    Exclude<UserRole, 'super_admin' | 'recruitment_admin' | 'finance_admin'>
  >(defaultRole);
  const [displayName, setDisplayName] = useState(firebaseUser?.displayName || '');
  const [phone, setPhone] = useState('');
  const [city, setCity] = useState('Harare');
  const [suburb, setSuburb] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  if (!open && !needsOnboarding) return null;

  const handleGoogleSignIn = async () => {
    setError('');
    setLoading(true);
    try {
      await signInWithGoogle();
      if (!needsOnboarding) {
        onClose();
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Sign-in could not be completed. Please try again.',
      );
    } finally {
      setLoading(false);
    }
  };

  const handleOnboardingSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    if (!displayName.trim() || !phone.trim() || !suburb.trim()) {
      setError('Please complete your name, phone number, and suburb.');
      return;
    }
    setLoading(true);
    try {
      await completeOnboarding({role, displayName, phone, city, suburb});
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save your account.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
    >
      <div className="w-full max-w-lg rounded-xl border border-zmc-line bg-zmc-surface p-6 sm:p-8 shadow-xl">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2
              id="auth-modal-title"
              className="font-display text-2xl font-semibold text-zmc-ink"
            >
              {firebaseUser && needsOnboarding
                ? 'Complete your ZMC account'
                : 'Sign in to Zimbabwe Maids Centre'}
            </h2>
            <p className="mt-1 text-sm text-zmc-ink-muted">
              {firebaseUser && needsOnboarding
                ? 'Choose how you will use the platform so we can set up the right dashboard.'
                : 'Access job postings, verified domestic workers, home services, or administration.'}
            </p>
          </div>
          {!needsOnboarding && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Close sign in dialog"
              className="rounded-lg p-2 text-zmc-ink-muted hover:bg-zmc-canvas hover:text-zmc-ink cursor-pointer"
            >
              <X className="h-5 w-5" />
            </button>
          )}
        </div>

        {error && (
          <div className="mt-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            {error}
          </div>
        )}

        {!firebaseUser ? (
          <div className="mt-6 space-y-4">
            <button
              type="button"
              disabled={loading}
              onClick={handleGoogleSignIn}
              className="flex min-h-12 w-full items-center justify-center gap-3 rounded-lg bg-zmc-orange px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-zmc-orange-hover disabled:opacity-60 cursor-pointer"
            >
              {loading ? 'Connecting...' : 'Continue with Google Account'}
            </button>
            <div className="border-t border-zmc-line pt-4 text-xs text-zmc-ink-muted leading-relaxed">
              Protected employee phone numbers, IDs, and administrative controls are verified
              server-side through Google Authentication and Firestore Security Rules.
            </div>
          </div>
        ) : (
          <form onSubmit={handleOnboardingSubmit} className="mt-6 space-y-4">
            <div>
              <span className="block text-sm font-medium text-zmc-ink mb-2">
                Select account type
              </span>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                {[
                  {id: 'employer', label: 'Employer / Client', icon: Users},
                  {id: 'employee', label: 'Job Seeker', icon: Briefcase},
                  {id: 'service_provider', label: 'Service Provider', icon: Home},
                ].map((opt) => {
                  const Icon = opt.icon;
                  const active = role === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setRole(opt.id as typeof role)}
                      className={`flex flex-col items-start gap-2 rounded-lg border p-3 text-left transition-colors cursor-pointer ${
                        active
                          ? 'border-zmc-orange bg-zmc-orange-soft text-zmc-ink'
                          : 'border-zmc-line bg-zmc-surface text-zmc-ink-secondary hover:bg-zmc-canvas'
                      }`}
                    >
                      <Icon
                        className={`h-4 w-4 ${active ? 'text-zmc-orange' : 'text-zmc-ink-muted'}`}
                        aria-hidden="true"
                      />
                      <span className="text-xs font-semibold leading-tight">{opt.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <label htmlFor="onboard-name" className="block text-sm font-medium text-zmc-ink">
                Full Name
              </label>
              <input
                id="onboard-name"
                type="text"
                required
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="e.g. Rudo Moyo"
                className="mt-1 w-full rounded-lg border border-zmc-line px-3.5 py-2.5 text-sm text-zmc-ink"
              />
            </div>

            <div>
              <label htmlFor="onboard-phone" className="block text-sm font-medium text-zmc-ink">
                Phone / WhatsApp Number
              </label>
              <input
                id="onboard-phone"
                type="tel"
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+263 77 123 4567"
                className="mt-1 w-full rounded-lg border border-zmc-line px-3.5 py-2.5 text-sm text-zmc-ink"
              />
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="onboard-city" className="block text-sm font-medium text-zmc-ink">
                  City
                </label>
                <select
                  id="onboard-city"
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-zmc-line bg-zmc-surface px-3.5 py-2.5 text-sm text-zmc-ink"
                >
                  {ZIMBABWE_CITIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="onboard-suburb" className="block text-sm font-medium text-zmc-ink">
                  Suburb
                </label>
                <input
                  id="onboard-suburb"
                  type="text"
                  required
                  value={suburb}
                  onChange={(e) => setSuburb(e.target.value)}
                  placeholder="e.g. Avondale"
                  className="mt-1 w-full rounded-lg border border-zmc-line px-3.5 py-2.5 text-sm text-zmc-ink"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="mt-2 flex min-h-11 w-full items-center justify-center gap-2 rounded-lg bg-zmc-green px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-zmc-green-hover disabled:opacity-60 cursor-pointer"
            >
              <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
              {loading ? 'Creating account...' : 'Create My Account'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
