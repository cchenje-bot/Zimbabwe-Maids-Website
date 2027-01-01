import {useState} from 'react';
import {ErrorBoundary} from './components/ErrorBoundary';
import {AuthProvider} from './context/AuthContext';
import {ThemeProvider} from './context/ThemeContext';
import {Navbar, type AppRoute} from './components/Navbar';
import {Footer} from './components/Footer';
import {AuthModal} from './components/AuthModal';
import {WhatsAppFloatingWidget} from './components/WhatsAppChatWidget';
import {HomePage, type QuickSearchTarget} from './pages/HomePage';
import {FindWorkersPage} from './pages/FindWorkersPage';
import {FindJobsPage} from './pages/FindJobsPage';
import {PostJobPage} from './pages/PostJobPage';
import {HomeServicesPage} from './pages/HomeServicesPage';
import {AboutPage, ContactPage, HowItWorksPage} from './pages/InfoPages';
import {DashboardPage} from './pages/DashboardPage';

function ZmcShell() {
  const [route, setRoute] = useState<AppRoute>('home');
  const [workerCategory, setWorkerCategory] = useState('');
  const [workerCity, setWorkerCity] = useState('');
  const [jobCategory, setJobCategory] = useState('');
  const [jobCity, setJobCity] = useState('');
  const [serviceCategory, setServiceCategory] = useState('');
  const [serviceCity, setServiceCity] = useState('');
  const [authOpen, setAuthOpen] = useState(false);
  const [authRole, setAuthRole] = useState<'employer' | 'employee' | 'service_provider'>('employer');

  const openAuth = (role: 'employer' | 'employee' | 'service_provider' = 'employer') => {
    setAuthRole(role);
    setAuthOpen(true);
  };

  const handleQuickSearch = (target: QuickSearchTarget, category: string, city: string) => {
    if (target === 'workers') {
      setWorkerCategory(category);
      setWorkerCity(city);
      setRoute('workers');
    } else if (target === 'jobs') {
      setJobCategory(category);
      setJobCity(city);
      setRoute('jobs');
    } else {
      setServiceCategory(category);
      setServiceCity(city);
      setRoute('services');
    }
    window.scrollTo({top: 0, behavior: 'smooth'});
  };

  const handleNavigate = (target: AppRoute) => {
    if (target === 'pricing') {
      setRoute('home');
      window.setTimeout(() => {
        document.getElementById('pricing-showcase')?.scrollIntoView({behavior: 'smooth'});
      }, 60);
      return;
    }
    setRoute(target);
  };

  return (
    <div className="flex min-h-screen flex-col bg-zmc-surface text-zmc-ink transition-colors duration-200">
      <Navbar route={route} onNavigate={handleNavigate} onOpenAuth={() => openAuth('employer')} />

      <div className="flex-1">
        {route === 'home' && (
          <HomePage
            onNavigate={handleNavigate}
            onQuickSearch={handleQuickSearch}
            onSelectCategory={(cat) => {
              setWorkerCategory(cat);
              setWorkerCity('');
            }}
            onOpenAuth={openAuth}
          />
        )}
        {route === 'workers' && (
          <FindWorkersPage
            initialCategory={workerCategory}
            initialCity={workerCity}
            onOpenAuth={openAuth}
          />
        )}
        {route === 'jobs' && (
          <FindJobsPage
            initialCategory={jobCategory}
            initialCity={jobCity}
            onOpenAuth={openAuth}
          />
        )}
        {route === 'post-job' && <PostJobPage onOpenAuth={openAuth} onNavigate={setRoute} />}
        {route === 'services' && (
          <HomeServicesPage
            initialCategory={serviceCategory}
            initialCity={serviceCity}
            onOpenAuth={openAuth}
          />
        )}
        {route === 'how-it-works' && <HowItWorksPage onNavigate={setRoute} />}
        {route === 'about' && <AboutPage />}
        {route === 'contact' && <ContactPage />}
        {route === 'dashboard' && (
          <DashboardPage onNavigate={setRoute} onOpenAuth={() => openAuth('employer')} />
        )}
      </div>

      <Footer onNavigate={setRoute} />

      <WhatsAppFloatingWidget route={route} />

      <AuthModal open={authOpen} defaultRole={authRole} onClose={() => setAuthOpen(false)} />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <ThemeProvider>
        <AuthProvider>
          <ZmcShell />
        </AuthProvider>
      </ThemeProvider>
    </ErrorBoundary>
  );
}
