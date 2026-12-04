import { Link } from '../router';
import { useI18n } from '../i18n/I18nProvider';
import { useAuth } from '../context/AuthContext';
import Icon from './Icon';

function StatusPage({ icon, title, text }) {
  const { t } = useI18n();
  const { user } = useAuth();
  return (
    <div className="flex flex-col items-center py-16 text-center">
      <div className="mb-5 flex h-16 w-16 items-center justify-center rounded-3xl bg-sun-100 text-amber-900 dark:bg-amber-900/40 dark:text-amber-100">
        <Icon name={icon} className="h-8 w-8" />
      </div>
      <h1 className="text-2xl font-bold" tabIndex={-1} data-page-title>{title}</h1>
      <p className="mt-2 max-w-md text-stone-600 dark:text-stone-400">{text}</p>
      <Link to={user?.role === 'expert' ? '/expert' : user ? '/' : '/login'} className="mt-6 inline-flex min-h-11 items-center gap-2 rounded-xl bg-leaf-700 px-4 font-semibold text-white hover:bg-leaf-800">
        <Icon name="home" /> {t('status.goHome')}
      </Link>
    </div>
  );
}

export function NotFound() {
  const { t } = useI18n();
  return <StatusPage icon="search" title={t('status.notFoundTitle')} text={t('status.notFoundText')} />;
}

export function Forbidden() {
  const { t } = useI18n();
  return <StatusPage icon="lock" title={t('status.forbiddenTitle')} text={t('status.forbiddenText')} />;
}

