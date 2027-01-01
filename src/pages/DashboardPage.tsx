import {LogOut} from 'lucide-react';
import {useAuth} from '../context/AuthContext';
import {AdminConsole} from './dashboard/AdminConsole';
import {UserDashboardPanels} from './dashboard/UserDashboardPanels';
import type {AppRoute} from '../components/Navbar';

interface DashboardPageProps {
  onNavigate: (route: AppRoute) => void;
  onOpenAuth: () => void;
}

export function DashboardPage({onNavigate, onOpenAuth}: DashboardPageProps) {
  const {authReady, firebaseUser, isAnyAdmin, signOutUser} = useAuth();

  if (!authReady) {
    return (
      <main className="mx-auto max-w-7xl px-4 py-16 text-center text-sm text-zmc-ink-muted">
        Loading workspace...
      </main>
    );
  }

  if (!firebaseUser) {
    return (
      <main className="mx-auto max-w-lg px-4 py-16 text-center">
        <div className="rounded-xl border border-zmc-line bg-zmc-surface p-8">
          <h1 className="font-display text-2xl font-bold text-zmc-ink">Sign in required</h1>
          <p className="mt-2 text-sm text-zmc-ink-muted">
            Sign in with your Google account to access your dashboard, posted jobs, applications,
            or administration console.
          </p>
          <button
            type="button"
            onClick={onOpenAuth}
            className="mt-5 rounded-lg bg-zmc-orange px-5 py-2.5 text-sm font-semibold text-white hover:bg-zmc-orange-hover cursor-pointer"
          >
            Login / Register
          </button>
        </div>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="mb-6 flex items-center justify-between gap-4 border-b border-zmc-line pb-4">
        <div className="text-xs font-medium text-zmc-ink-muted">
          Zimbabwe Maids Centre · {isAnyAdmin ? 'Administration Console' : 'Member Dashboard'}
        </div>
        <button
          type="button"
          onClick={async () => {
            await signOutUser();
            onNavigate('home');
          }}
          className="inline-flex items-center gap-1.5 rounded-lg border border-zmc-line bg-zmc-surface px-3 py-1.5 text-xs font-semibold text-zmc-ink hover:border-zmc-ink cursor-pointer"
        >
          <LogOut className="h-3.5 w-3.5" />
          Sign Out
        </button>
      </div>

      {isAnyAdmin ? (
        <AdminConsole />
      ) : (
        <UserDashboardPanels
          onGoToPage={(r) => {
            onNavigate(r);
            window.scrollTo({top: 0, behavior: 'smooth'});
          }}
        />
      )}
    </main>
  );
}
