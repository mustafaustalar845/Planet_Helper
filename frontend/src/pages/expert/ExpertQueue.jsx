import { api } from '../../api';
import { useI18n } from '../../i18n/I18nProvider';
import { useAsync } from '../../lib/useAsync';
import { formatDateTime } from '../../lib/dates';
import { Link } from '../../router';
import { Button, Card, EmptyState, ErrorState, Notice, PageHeader, SkeletonList } from '../../components/ui';
import { LocationBadge, useSpeciesLabel } from '../../components/plant';
import Icon from '../../components/Icon';
import { OutcomeBadge } from '../cases/caseUi';

export default function ExpertQueue() {
  const { t, lang } = useI18n();
  const speciesLabel = useSpeciesLabel();
  const { data, error, loading, reload } = useAsync(() => api.expertQueue(), []);

  return (
    <div>
      <PageHeader
        title={t('expert.title')}
        subtitle={t('expert.subtitle')}
        actions={<Button variant="secondary" icon="refresh" onClick={reload} loading={loading && !!data}>{t('common.refresh')}</Button>}
      />
      <Notice tone="gray" icon="lock" className="mb-5">{t('expert.privacy')}</Notice>
      {loading && !data && <SkeletonList rows={3} />}
      {error && (error.code === 'expert_unavailable'
        ? <Notice tone="sun" icon="clock">{t('errors.expert_unavailable')}</Notice>
        : <ErrorState error={error} onRetry={reload} />)}
      {data && data.length === 0 && <EmptyState icon="shield" title={t('expert.emptyTitle')} text={t('expert.emptyText')} />}
      {data && data.length > 0 && (
        <ul className="space-y-3">
          {data.map((c) => (
            <li key={c.id}>
              <Card as={Link} to={`/expert/cases/${c.id}`} className="flex items-center gap-4 p-4 transition hover:shadow-lg">
                <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-sky-100 text-sky-900 dark:bg-sky-900/50 dark:text-sky-100"><Icon name="leaf" /></span>
                <div className="min-w-0 flex-1">
                  <h2 className="font-bold">{speciesLabel(c.speciesId)} <span className="font-normal text-stone-600 dark:text-stone-400">· {t('expert.owner', { alias: c.ownerAlias })}</span></h2>
                  <p className="text-xs text-stone-600 dark:text-stone-400">{t('expert.requestedAt', { time: formatDateTime(c.requestedAt, lang) })}</p>
                  <div className="mt-2 flex flex-wrap gap-1.5"><LocationBadge location={c.location} /><OutcomeBadge code={c.outcomeCode} /></div>
                </div>
                <Icon name="chevronRight" className="h-5 w-5 text-stone-400" />
              </Card>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
