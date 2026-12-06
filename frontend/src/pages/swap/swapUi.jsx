import { useI18n } from '../../i18n/I18nProvider';
import { Badge, Notice } from '../../components/ui';

export function SafetyNotice({ className = '' }) {
  const { t } = useI18n();
  return (
    <Notice tone="sun" icon="alert" title={t('swap.safetyTitle')} className={className}>
      {t('swap.safetyText')}
    </Notice>
  );
}

export function PreviewBadge() {
  const { t } = useI18n();
  return <Badge tone="violet" icon="flask" className="whitespace-normal">{t('swap.preview')}</Badge>;
}

export function KindBadge({ kind }) {
  const { t } = useI18n();
  const map = { seedling: ['green', 'sprout'], seed: ['sun', 'leaf'], cutting: ['sky', 'leaf'] };
  const [tone, icon] = map[kind] || map.seedling;
  return <Badge tone={tone} icon={icon}>{t(`swap.kind.${kind}`)}</Badge>;
}

export const REQUEST_TONE = { pending: 'sky', accepted: 'green', declined: 'gray', withdrawn: 'gray' };

export function RequestBadge({ status }) {
  const { t } = useI18n();
  return <Badge tone={REQUEST_TONE[status] || 'gray'}>{t(`swap.requestStatus.${status}`)}</Badge>;
}
