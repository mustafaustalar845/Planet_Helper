import { useEffect, useState } from 'react';
import { RouterProvider, useRouter, matchPath } from './router';
import { I18nProvider } from './i18n/I18nProvider';
import { ThemeProvider } from './context/ThemeContext';
import { ToastProvider } from './context/ToastContext';
import { ConfirmProvider } from './context/ConfirmContext';
import { NetworkProvider } from './context/NetworkContext';
import { AuthProvider, useAuth } from './context/AuthContext';
import Layout, { MenuPage } from './components/Layout';
import { ErrorState, Skeleton } from './components/ui';
import OfflineBanner from './components/OfflineBanner';
import { NotFound, Forbidden } from './components/StatusPages';
import { onApiEvent } from './api';
import { Login, Register, ForgotPassword, ResetPassword, PrivacyPage } from './pages/auth/AuthPages';
import Dashboard from './pages/Dashboard';
import PlantsList from './pages/plants/PlantsList';
import PlantForm from './pages/plants/PlantForm';
import PlantDetail from './pages/plants/PlantDetail';
import CalendarPage from './pages/CalendarPage';
import WeatherPage from './pages/WeatherPage';
import CasesList from './pages/cases/CasesList';
import NewCase from './pages/cases/NewCase';
import CaseDetail from './pages/cases/CaseDetail';
import ExpertQueue from './pages/expert/ExpertQueue';
import ExpertCase from './pages/expert/ExpertCase';
import SwapHome from './pages/swap/SwapHome';
import NewListing from './pages/swap/NewListing';
import ListingDetail from './pages/swap/ListingDetail';
import Conversation from './pages/swap/Conversation';
import Settings from './pages/Settings';

// access: 'public' (signed-out only), 'open' (anyone), 'owner', 'expert', 'user' (any signed-in role)
const ROUTES = [
  { path: '/login', access: 'public', render: () => <Login /> },
  { path: '/register', access: 'public', render: () => <Register /> },
  { path: '/forgot-password', access: 'public', render: () => <ForgotPassword /> },
  { path: '/reset-password', access: 'open', render: () => <ResetPassword /> },
  { path: '/privacy', access: 'open', render: () => <PrivacyPage /> },
  { path: '/', access: 'owner', render: () => <Dashboard /> },
  { path: '/plants', access: 'owner', render: () => <PlantsList /> },
  { path: '/plants/new', access: 'owner', render: () => <PlantForm /> },
  { path: '/plants/:id', access: 'owner', render: ({ id }) => <PlantDetail id={id} /> },
  { path: '/plants/:id/edit', access: 'owner', render: ({ id }) => <PlantForm id={id} /> },
  { path: '/calendar', access: 'owner', render: () => <CalendarPage /> },
  { path: '/weather', access: 'owner', render: () => <WeatherPage /> },
  { path: '/cases', access: 'owner', render: () => <CasesList /> },
  { path: '/cases/new', access: 'owner', render: () => <NewCase /> },
  { path: '/cases/:id', access: 'owner', render: ({ id }) => <CaseDetail id={id} /> },
  { path: '/swap', access: 'owner', render: () => <SwapHome /> },
  { path: '/swap/new', access: 'owner', render: () => <NewListing /> },
  { path: '/swap/listings/:id', access: 'owner', render: ({ id }) => <ListingDetail id={id} /> },
  { path: '/swap/requests/:id', access: 'owner', render: ({ id }) => <Conversation id={id} /> },
  { path: '/expert', access: 'expert', render: () => <ExpertQueue /> },
  { path: '/expert/cases/:id', access: 'expert', render: ({ id }) => <ExpertCase id={id} /> },
  { path: '/settings', access: 'user', render: () => <Settings /> },
  { path: '/menu', access: 'user', render: () => <MenuPage /> },
];

function FullPageLoading() {
  return (
    <div className="mx-auto max-w-3xl space-y-4 p-6" aria-busy="true">
      <Skeleton className="h-10 w-48" />
      <Skeleton className="h-28 w-full rounded-3xl" />
      <Skeleton className="h-28 w-full rounded-3xl" />
    </div>
  );
}

function Redirect({ to }) {
  const { navigate } = useRouter();
  useEffect(() => {
    navigate(to, { replace: true });
  }, [navigate, to]);
  return null;
}

function Routes() {
  const { path, search } = useRouter();
  const { user, loading, bootError, retryBoot } = useAuth();
  const [epoch, setEpoch] = useState(0);

  // Demo clock changes re-mount the page so every date is recalculated.
  useEffect(() => onApiEvent('clock', () => setEpoch((e) => e + 1)), []);

  // Move focus to the page title after navigation (screen readers + keyboard).
  useEffect(() => {
    window.scrollTo(0, 0);
    const id = setTimeout(() => {
      const h = document.querySelector('[data-page-title]');
      if (h && document.activeElement === document.body) h.focus({ preventScroll: true });
    }, 60);
    return () => clearTimeout(id);
  }, [path]);

  let route = null;
  let params = {};
  for (const r of ROUTES) {
    const m = matchPath(r.path, path);
    if (m) {
      route = r;
      params = m;
      break;
    }
  }

  if (loading) return <FullPageLoading />;
  if (bootError) {
    return (
      <div className="min-h-dvh">
        <OfflineBanner />
        <div className="mx-auto max-w-lg p-6 pt-16"><ErrorState error={bootError} onRetry={retryBoot} /></div>
      </div>
    );
  }

  if (!route) return user ? <Layout><NotFound /></Layout> : <Redirect to="/login" />;

  if (route.access === 'public') {
    if (user) return <Redirect to={user.role === 'expert' ? '/expert' : '/'} />;
    return <div key={epoch}>{route.render(params)}</div>;
  }
  if (route.access === 'open') return <div key={epoch}>{route.render(params)}</div>;

  if (!user) return <Redirect to={`/login?next=${encodeURIComponent(path + search)}`} />;

  if (route.path === '/' && user.role === 'expert') return <Redirect to="/expert" />;
  const allowed = route.access === 'user' || route.access === user.role;
  return (
    <Layout>
      <div key={`${path}-${epoch}`}>{allowed ? route.render(params) : <Forbidden />}</div>
    </Layout>
  );
}

export default function App() {
  return (
    <I18nProvider>
      <ThemeProvider>
        <RouterProvider>
          <ToastProvider>
            <ConfirmProvider>
              <NetworkProvider>
                <AuthProvider>
                  <Routes />
                </AuthProvider>
              </NetworkProvider>
            </ConfirmProvider>
          </ToastProvider>
        </RouterProvider>
      </ThemeProvider>
    </I18nProvider>
  );
}

