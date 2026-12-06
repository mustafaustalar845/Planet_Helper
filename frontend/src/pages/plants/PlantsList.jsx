import { useMemo, useState } from 'react';
import { api } from '../../api';
import { useI18n } from '../../i18n/I18nProvider';
import { useAsync } from '../../lib/useAsync';
import { wateringDue } from '../../lib/care';
import { Link } from '../../router';
import { Badge, Card, EmptyState, ErrorState, PageHeader, Segmented, SkeletonCards, inputCls } from '../../components/ui';
import { DueBadge, IntervalSource, LocationBadge, PlantThumb, useSpeciesLabel } from '../../components/plant';
import Icon from '../../components/Icon';

export default function PlantsList() {
  const { t, tn, lang } = useI18n();
  const speciesLabel = useSpeciesLabel();
  const { data: plants, error, loading, reload } = useAsync(() => api.listPlants(), []);
  const [q, setQ] = useState('');
  const [where, setWhere] = useState('all');
  const [status, setStatus] = useState('active');

  const visible = useMemo(() => {
    const query = q.trim().toLocaleLowerCase(lang === 'tr' ? 'tr' : 'en');
    return (plants || [])
      .filter((p) => (status === 'archived' ? p.archived : !p.archived))
      .filter((p) => where === 'all' || p.location === where)
      .filter((p) => !query || `${p.name} ${speciesLabel(p.speciesId)}`.toLocaleLowerCase(lang === 'tr' ? 'tr' : 'en').includes(query))
      .sort((a, b) => (status === 'active' ? wateringDue(a).localeCompare(wateringDue(b)) : a.name.localeCompare(b.name)));
  }, [plants, q, where, status, lang]); // eslint-disable-line react-hooks/exhaustive-deps

  const addBtn = (
    <Link to="/plants/new" className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-leaf-700 px-4 text-sm font-semibold text-white shadow-sm hover:bg-leaf-800">
      <Icon name="plus" /> {t('plants.add')}
    </Link>
  );

  const archivedCount = (plants || []).filter((p) => p.archived).length;

  return (
    <div>
      <PageHeader title={t('plants.title')} subtitle={t('plants.subtitle')} actions={addBtn} />

      <div className="mb-5 flex flex-col gap-3 lg:flex-row lg:items-center">
        <div className="relative flex-1">
          <label htmlFor="plant-search" className="sr-only">{t('plants.search')}</label>
          <Icon name="search" className="pointer-events-none absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-stone-500" />
          <input id="plant-search" type="search" className={`${inputCls} pl-11`} placeholder={t('plants.search')} value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <div className="flex flex-wrap gap-2">
          <Segmented label={t('plants.filterLocation')} value={where} onChange={setWhere} options={[
            { value: 'all', label: t('common.all') },
            { value: 'indoor', label: t('plants.indoor') },
            { value: 'outdoor', label: t('plants.outdoor') },
          ]} />
          <Segmented label={t('plants.filterStatus')} value={status} onChange={setStatus} options={[
            { value: 'active', label: t('plants.active') },
            { value: 'archived', label: `${t('plants.archived')}${archivedCount ? ` (${archivedCount})` : ''}` },
          ]} />
        </div>
      </div>

      {loading && !plants && <SkeletonCards count={6} />}
      {error && <ErrorState error={error} onRetry={reload} />}

      {plants && plants.filter((p) => !p.archived).length === 0 && status === 'active' && !q && where === 'all' && (
        <EmptyState icon="leaf" title={t('plants.emptyTitle')} text={t('plants.emptyText')} action={addBtn} />
      )}
      {plants && status === 'archived' && archivedCount === 0 && (
        <EmptyState icon="archive" title={t('plants.noArchived')} text={t('plants.noArchivedText')} />
      )}
      {plants && visible.length === 0 && (q || where !== 'all') && (
        <p className="rounded-2xl border border-dashed border-stone-300 p-8 text-center text-sm text-stone-600 dark:border-stone-700 dark:text-stone-400">{t('plants.noResults')}</p>
      )}

      {visible.length > 0 && (
        <>
          <p className="sr-only" aria-live="polite">{tn('plants.count', visible.length)}</p>
          <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {visible.map((p) => (
              <li key={p.id}>
                <Card as={Link} to={`/plants/${p.id}`} className="flex h-full flex-col p-4 transition hover:-translate-y-0.5 hover:shadow-lg">
                  <div className="flex gap-3">
                    <PlantThumb plant={p} />
                    <div className="min-w-0 flex-1">
                      <h2 className="truncate font-bold text-stone-900 dark:text-white">{p.name}</h2>
                      <p className="truncate text-sm text-stone-600 dark:text-stone-400">{speciesLabel(p.speciesId)}</p>
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        <LocationBadge location={p.location} />
                        {p.archived ? <Badge tone="gray" icon="archive">{t('plants.archived')}</Badge> : <DueBadge due={wateringDue(p)} />}
                      </div>
                    </div>
                  </div>
                  <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-stone-100 pt-3 text-xs text-stone-600 dark:border-stone-800 dark:text-stone-400">
                    <span>{tn('plants.everyDays', p.wateringIntervalDays)}</span>
                    <IntervalSource source={p.intervalSource} />
                  </div>
                </Card>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
