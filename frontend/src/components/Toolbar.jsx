// Language and theme switches (used in the header, sidebar and auth pages).
import Icon from './Icon';
import { useI18n } from '../i18n/I18nProvider';
import { useTheme } from '../context/ThemeContext';

export function LangToggle({ className = '' }) {
  const { lang, setLang, t } = useI18n();
  const next = lang === 'tr' ? 'en' : 'tr';
  return (
    <button
      type="button"
      onClick={() => setLang(next)}
      className={`tap inline-flex h-10 items-center gap-1.5 rounded-xl px-2.5 text-sm font-bold text-stone-700 hover:bg-stone-100 dark:text-stone-200 dark:hover:bg-stone-800 ${className}`}
      aria-label={t('common.switchLanguage')}
      title={t('common.switchLanguage')}
    >
      <Icon name="globe" className="h-5 w-5" />
      <span aria-hidden="true">{next.toUpperCase()}</span>
    </button>
  );
}

export function ThemeToggle({ className = '' }) {
  const { theme, setTheme } = useTheme();
  const { t } = useI18n();
  const dark = theme === 'dark';
  return (
    <button
      type="button"
      onClick={() => setTheme(dark ? 'light' : 'dark')}
      className={`tap inline-flex h-10 w-10 items-center justify-center rounded-xl text-stone-700 hover:bg-stone-100 dark:text-stone-200 dark:hover:bg-stone-800 ${className}`}
      aria-label={dark ? t('settings.themeLight') : t('settings.themeDark')}
      title={dark ? t('settings.themeLight') : t('settings.themeDark')}
      aria-pressed={dark}
    >
      <Icon name={dark ? 'sun' : 'moon'} className="h-5 w-5" />
    </button>
  );
}
