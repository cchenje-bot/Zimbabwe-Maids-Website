import {useState} from 'react';
import {LayoutDashboard, Menu, User, X} from 'lucide-react';
import {useAuth} from '../context/AuthContext';
import {ZMC_IMAGES} from '../lib/constants';
import {ThemeToggle} from './ThemeToggle';

export type AppRoute =
  | 'home'
  | 'workers'
  | 'jobs'
  | 'post-job'
  | 'services'
  | 'pricing'
  | 'how-it-works'
  | 'about'
  | 'contact'
  | 'dashboard';

interface NavbarProps {
  route: AppRoute;
  onNavigate: (route: AppRoute) => void;
  onOpenAuth: () => void;
}

const NAV_ITEMS: {id: AppRoute; label: string}[] = [
  {id: 'home', label: 'Home'},
  {id: 'workers', label: 'Find Workers'},
  {id: 'jobs', label: 'Find Jobs'},
  {id: 'post-job', label: 'Post a Job'},
  {id: 'services', label: 'Home Services'},
  {id: 'pricing', label: 'Pricing'},
];

export function Navbar({route, onNavigate, onOpenAuth}: NavbarProps) {
  const {firebaseUser, isAnyAdmin} = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);

  const handleNav = (id: AppRoute) => {
    onNavigate(id);
    setMobileOpen(false);
    window.scrollTo({top: 0, behavior: 'smooth'});
  };

  return (
    <header className="sticky top-0 z-40 border-b border-zmc-line bg-zmc-surface/95 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
        <button
          type="button"
          onClick={() => handleNav('home')}
          className="flex items-center gap-2.5 font-display text-lg font-bold tracking-tight text-zmc-ink whitespace-nowrap shrink-0 cursor-pointer"
        >
          <img
            src={ZMC_IMAGES.logo}
            alt="Zimbabwe Maids Centre logo"
            className="h-10 w-10 rounded-full object-contain shrink-0"
          />
          <span>Zimbabwe Maids Centre</span>
        </button>

        <nav
          aria-label="Primary navigation"
          className="hidden lg:flex items-center gap-6 text-sm font-medium text-zmc-ink-secondary"
        >
          {NAV_ITEMS.map((item) => {
            const active = route === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNav(item.id)}
                className={`whitespace-nowrap shrink-0 py-1 transition-colors cursor-pointer ${
                  active
                    ? 'text-zmc-orange font-semibold'
                    : 'hover:text-zmc-ink hover:underline hover:underline-offset-4'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        <div className="flex items-center gap-2 shrink-0">
          <ThemeToggle />
          {firebaseUser ? (
            <button
              type="button"
              onClick={() => handleNav('dashboard')}
              className="hidden sm:inline-flex items-center gap-2 rounded-lg bg-zmc-ink px-4 py-2 text-sm font-semibold text-white whitespace-nowrap shrink-0 transition-colors hover:bg-zmc-ink-secondary cursor-pointer"
            >
              <LayoutDashboard className="h-4 w-4" aria-hidden="true" />
              {isAnyAdmin ? 'Admin Console' : 'My Dashboard'}
            </button>
          ) : (
            <button
              type="button"
              onClick={onOpenAuth}
              className="hidden sm:inline-flex items-center gap-2 rounded-lg bg-zmc-orange px-4 py-2 text-sm font-semibold text-white whitespace-nowrap shrink-0 transition-colors hover:bg-zmc-orange-hover cursor-pointer"
            >
              <User className="h-4 w-4" aria-hidden="true" />
              Login / Register
            </button>
          )}

          <button
            type="button"
            aria-label={mobileOpen ? 'Close menu' : 'Open menu'}
            aria-expanded={mobileOpen}
            onClick={() => setMobileOpen((prev) => !prev)}
            className="inline-flex h-10 w-10 items-center justify-center rounded-lg text-zmc-ink hover:bg-zmc-canvas lg:hidden cursor-pointer"
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <div className="border-t border-zmc-line bg-zmc-surface px-4 py-3 lg:hidden">
          <nav className="flex flex-col gap-1">
            {NAV_ITEMS.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNav(item.id)}
                className={`flex min-h-11 items-center rounded-lg px-3 text-left text-sm font-medium cursor-pointer ${
                  route === item.id
                    ? 'bg-zmc-orange-soft text-zmc-orange font-semibold'
                    : 'text-zmc-ink-secondary hover:bg-zmc-canvas'
                }`}
              >
                {item.label}
              </button>
            ))}
            {firebaseUser ? (
              <button
                type="button"
                onClick={() => handleNav('dashboard')}
                className="mt-2 flex min-h-11 w-full items-center justify-center gap-2 rounded-lg bg-zmc-ink px-4 text-sm font-semibold text-white cursor-pointer"
              >
                <LayoutDashboard className="h-4 w-4" />
                {isAnyAdmin ? 'Admin Console' : 'My Dashboard'}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setMobileOpen(false);
                  onOpenAuth();
                }}
                className="mt-2 flex min-h-11 w-full items-center justify-center gap-2 rounded-lg bg-zmc-orange px-4 text-sm font-semibold text-white cursor-pointer"
              >
                <User className="h-4 w-4" />
                Login / Register
              </button>
            )}
          </nav>
        </div>
      )}
    </header>
  );
}
