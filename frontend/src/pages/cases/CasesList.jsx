import { api } from '../../api';
import { useI18n } from '../../i18n/I18nProvider';
import { useAsync } from '../../lib/useAsync';
import { formatDateTime } from '../../lib/dates';
import { Link } from '../../router';
import { Badge, Card, EmptyState, ErrorState, Notice, PageHeader, PrivatePhoto, SkeletonList } from '../../components/ui';
import { useSpeciesLabel } from '../../components/plant';
import Icon from '../../components/Icon';
import { OutcomeBadge, ReviewBadge } from './caseUi';

export default function CasesList() {
  const { t, lang } = useI18n();
  const speciesLabel = useSpeciesLabel();
  const { data: cases, error, loading, reload } = useAsync(() => api.listCases(), []);

  const newBtn = (
    <Link to="/cases/new" className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-leaf-700 px-4 text-sm font-semibold text-white hover:bg-leaf-800">
      <Icon name="camera" /> {t('cases.newScan')}
    </Link>
  );

  return (
    <div>
      <PageHeader title={t('cases.title')} subtitle={t('cases.subtitle')} actions={newBtn} />
      <Notice tone="sun" icon="info" className="mb-5">{t('cases.disclaimer')}</Notice>
      {loading && !cases && <SkeletonList rows={4} />}
      {error && <ErrorState error={error} onRetry={reload} />}
      {cases && cases.length === 0 && <EmptyState icon="camera" title={t('cases.emptyTitle')} text={t('cases.emptyText')} action={newBtn} />}
      {cases && cases.length > 0 && (
        <ul className="space-y-3">
          {cases.map((c) => (
            <li key={c.id}>
              <Card as={Link} to={`/cases/${c.id}`} className="flex items-center gap-4 p-3 transition hover:shadow-lg sm:p-4">
                <PrivatePhoto load={() => api.getCasePhoto(c.id)} alt={t('cases.photoAlt', { name: c.plantName })} className="h-16 w-16 shrink-0 rounded-2xl" deps={[c.id, c.lastPhotoAt]} />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="truncate font-bold">{c.plantName}</h2>
                    {c.plantArchived && <Badge tone="gray" icon="archive">{t('plants.archived')}</Badge>}
                  </div>
                  <p className="text-xs text-stone-600 dark:text-stone-400">{speciesLabel(c.speciesId)} · {formatDateTime(c.createdAt, lang)}</p>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    <OutcomeBadge code={c.outcome?.code} />
                    <ReviewBadge status={c.review.status} />
                  </div>
                </div>
                <Icon name="chevronRight" className="hidden h-5 w-5 text-stone-400 sm:block" />
              </Card>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
