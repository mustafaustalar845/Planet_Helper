import Icon from './Icon';
import { useOnline } from '../context/NetworkContext';
import { useI18n } from '../i18n/I18nProvider';

export default function OfflineBanner() {
  const online = useOnline();
  const { t } = useI18n();
  if (online) return null;
  return (
    <div role="alert" className="flex items-center gap-2 bg-stone-900 px-4 py-2.5 text-sm font-medium text-white dark:bg-stone-100 dark:text-stone-900">
      <Icon name="wifiOff" className="h-5 w-5 shrink-0" />
      <span>{t('common.offline')}</span>
    </div>
  );
}
