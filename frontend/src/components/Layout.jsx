import { NavLink, Link } from '../router';
import Icon from './Icon';
import Brand from './Brand';
import OfflineBanner from './OfflineBanner';
import { LangToggle, ThemeToggle } from './Toolbar';
import { DemoButton } from './DemoPanel';
import { useAuth } from '../context/AuthContext';
import { useI18n } from '../i18n/I18nProvider';
import { USE_MOCK } from '../api';
import { useDemo } from '../lib/useDemo';

export function navItems(role, swapEnabled) {
  if (role === 'expert') {
    return [
      { to: '/expert', icon: 'shield', key: 'nav.expertQueue' },
      { to: '/settings', icon: 'settings', key: 'nav.settings' },
    ];
  }
  return [
    { to: '/', icon: 'home', key: 'nav.home', end: true },
    { to: '/plants', icon: 'leaf', key: 'nav.plants' },
    { to: '/calendar', icon: 'calendar', key: 'nav.calendar' },
    { to: '/weather', icon: 'cloud', key: 'nav.weather' },
    { to: '/cases', icon: 'camera', key: 'nav.cases' },
    ...(swapEnabled ? [{ to: '/swap', icon: 'swap', key: 'nav.swap' }] : []),
    { to: '/settings', icon: 'settings', key: 'nav.settings' },
  ];
}

function mobileItems(role) {
  if (role === 'expert') {
    return [
      { to: '/expert', icon: 'shield', key: 'nav.expertQueueShort' },
      { to: '/settings', icon: 'settings', key: 'nav.settings' },
    ];
  }
  return [
    { to: '/', icon: 'home', key: 'nav.homeShort', end: true },
    { to: '/plants', icon: 'leaf', key: 'nav.plantsShort' },
    { to: '/calendar', icon: 'calendar', key: 'nav.calendarShort' },
    { to: '/cases', icon: 'camera', key: 'nav.casesShort' },
    { to: '/menu', icon: 'menu', key: 'nav.more' },
  ];
}

export default function Layout({ children }) {
  const { user, logout } = useAuth();
  const { t } = useI18n();
  const { swapEnabled } = useDemo();
  const items = navItems(user?.role, swapEnabled);
  const mobile = mobileItems(user?.role);

  return (
    <div className="min-h-dvh lg:flex">
      <a href="#main" className="sr-only z-[70] rounded-xl bg-leaf-700 px-4 py-2 font-semibold text-white focus:not-sr-only focus:fixed focus:left-3 focus:top-3">
        {t('common.skipToContent')}
      </a>

      {/* Desktop sidebar */}
      <aside className="sticky top-0 hidden h-dvh w-72 shrink-0 flex-col border-r border-stone-200 bg-white/80 px-4 py-5 backdrop-blur lg:flex dark:border-stone-800 dark:bg-stone-900/80">
        <div className="px-2"><Brand to={user?.role === 'expert' ? '/expert' : '/'} /></div>
        <nav aria-label={t('nav.main')} className="mt-8 flex flex-1 flex-col gap-1 overflow-y-auto">
          {items.map((n) => (
            <NavLink
              key={n.to}
              to={n.to}
              end={n.end}
              className={(active) => `group flex min-h-11 items-center gap-3 rounded-2xl px-3 text-[15px] font-semibold transition ${active ? 'bg-leaf-100 text-leaf-900 dark:bg-leaf-900/50 dark:text-leaf-100' : 'text-stone-700 hover:bg-stone-100 dark:text-stone-300 dark:hover:bg-stone-800'}`}
            >
              <Icon name={n.icon} className="h-5 w-5" />
              {t(n.key)}
            </NavLink>
          ))}
        </nav>
        <div className="space-y-3 border-t border-stone-200 pt-4 dark:border-stone-800">
          <div className="flex items-center gap-1">
            <LangToggle />
            <ThemeToggle />
            <DemoButton className="ml-auto" />
          </div>
          <div className="flex items-center gap-3 rounded-2xl bg-stone-50 p-3 dark:bg-stone-800/60">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-leaf-100 font-bold text-leaf-900 dark:bg-leaf-900 dark:text-leaf-100">
              {(user?.displayName || '?').slice(0, 1).toUpperCase()}
            </div>
            <div className="min-w-0 flex-1">
              <div className="truncate text-sm font-semibold">{user?.displayName}</div>
              <div className="truncate text-xs text-stone-600 dark:text-stone-400">{t(`roles.${user?.role}`)}</div>
            </div>
            <button type="button" onClick={logout} className="tap rounded-lg p-2 text-stone-600 hover:bg-stone-200 dark:text-stone-300 dark:hover:bg-stone-700" aria-label={t('auth.logout')} title={t('auth.logout')}>
              <Icon name="logout" className="h-5 w-5" />
            </button>
          </div>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        {/* Mobile header */}
        <header className="sticky top-0 z-30 flex items-center justify-between gap-2 border-b border-stone-200 bg-paper/90 px-4 py-2.5 backdrop-blur lg:hidden dark:border-stone-800 dark:bg-stone-950/90">
          <Brand to={user?.role === 'expert' ? '/expert' : '/'} />
          <div className="flex items-center gap-0.5">
            <DemoButton className="px-2" />
            <LangToggle className="px-2" />
            <ThemeToggle />
          </div>
        </header>
        <OfflineBanner />
        {USE_MOCK && (
          <div className="border-b border-sun-300/60 bg-sun-50 px-4 py-1.5 text-center text-xs font-medium text-amber-950 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-100">
            {t('demo.banner')}
          </div>
        )}
        <main id="main" tabIndex={-1} className="flex-1 px-4 pb-28 pt-6 outline-none sm:px-6 lg:px-10 lg:pb-12 lg:pt-8">
          <div className="page-enter mx-auto w-full max-w-6xl">{children}</div>
        </main>
      </div>

      {/* Mobile bottom navigation */}
      <nav aria-label={t('nav.main')} className={`fixed inset-x-0 bottom-0 z-30 grid border-t border-stone-200 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden dark:border-stone-800 dark:bg-stone-900/95 ${mobile.length === 5 ? 'grid-cols-5' : 'grid-cols-2'}`}>
        {mobile.map((n) => (
          <NavLink
            key={n.to}
            to={n.to}
            end={n.end}
            className={(active) => `flex min-h-16 flex-col items-center justify-center gap-1 text-[11px] font-semibold ${active ? 'text-leaf-800 dark:text-leaf-300' : 'text-stone-600 dark:text-stone-400'}`}
          >
            {(active) => (
              <>
                <span className={`flex h-8 w-14 items-center justify-center rounded-full transition ${active ? 'bg-leaf-100 dark:bg-leaf-900/60' : ''}`}>
                  <Icon name={n.icon} className="h-5 w-5" />
                </span>
                {t(n.key)}
              </>
            )}
          </NavLink>
        ))}
      </nav>
    </div>
  );
}

export function MenuPage() {
  const { user, logout } = useAuth();
  const { t } = useI18n();
  const { swapEnabled } = useDemo();
  const items = navItems(user?.role, swapEnabled);
  return (
    <div>
      <h1 className="mb-5 text-2xl font-bold" tabIndex={-1} data-page-title>{t('nav.more')}</h1>
      <ul className="overflow-hidden rounded-3xl border border-stone-200 bg-white dark:border-stone-800 dark:bg-stone-900">
        {items.map((n) => (
          <li key={n.to} className="border-b border-stone-100 last:border-0 dark:border-stone-800">
            <Link to={n.to} className="flex min-h-14 items-center gap-3 px-4 font-semibold hover:bg-stone-50 dark:hover:bg-stone-800">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-leaf-50 text-leaf-800 dark:bg-leaf-900/40 dark:text-leaf-200"><Icon name={n.icon} /></span>
              <span className="flex-1">{t(n.key)}</span>
              <Icon name="chevronRight" className="h-5 w-5 text-stone-400" />
            </Link>
          </li>
        ))}
        <li>
          <button type="button" onClick={logout} className="flex min-h-14 w-full items-center gap-3 px-4 text-left font-semibold text-coral-800 hover:bg-coral-50 dark:text-coral-300 dark:hover:bg-coral-950/30">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-coral-50 dark:bg-coral-950/40"><Icon name="logout" /></span>
            {t('auth.logout')}
          </button>
        </li>
      </ul>
    </div>
  );
}
