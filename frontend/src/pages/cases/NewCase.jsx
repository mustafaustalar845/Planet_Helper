import { useEffect, useState } from 'react';
import { api } from '../../api';
import { useI18n } from '../../i18n/I18nProvider';
import { useToast } from '../../context/ToastContext';
import { useAsync } from '../../lib/useAsync';
import { Link, useRouter } from '../../router';
import { Card, EmptyState, ErrorState, Field, PageHeader, Skeleton, inputCls } from '../../components/ui';
import { useSpeciesLabel } from '../../components/plant';
import Icon from '../../components/Icon';
import { UploadFlow } from './caseUi';

export default function NewCase() {
  const { t } = useI18n();
  const notify = useToast();
  const { navigate, query } = useRouter();
  const speciesLabel = useSpeciesLabel();
  const { data: plants, error, loading, reload } = useAsync(() => api.listPlants(), []);
  const active = (plants || []).filter((p) => !p.archived); // only active plants (FR-07)
  const [plantId, setPlantId] = useState('');

  useEffect(() => {
    if (!plants) return;
    const wanted = query.get('plant');
    if (wanted && active.some((p) => p.id === wanted)) setPlantId(wanted);
    else if (active.length === 1) setPlantId(active[0].id);
  }, [plants]); // eslint-disable-line react-hooks/exhaustive-deps

  const submit = ({ file, submissionKey, onProgress }) => api.createCase({ plantId, file, submissionKey, onProgress });

  const done = (c) => {
    notify(c.duplicate ? t('cases.alreadyCreated') : t('cases.created'));
    navigate(`/cases/${c.id}`, { replace: true });
  };

  return (
    <div className="mx-auto max-w-2xl">
      <Link to="/cases" className="mb-4 inline-flex items-center gap-1 text-sm font-semibold text-stone-600 hover:text-stone-900 dark:text-stone-400 dark:hover:text-white">
        <Icon name="chevronLeft" className="h-4 w-4" /> {t('cases.title')}
      </Link>
      <PageHeader title={t('cases.newTitle')} subtitle={t('cases.newSubtitle')} />
      {error && <ErrorState error={error} onRetry={reload} />}
      {loading && !plants && <Skeleton className="h-64 w-full rounded-3xl" />}
      {plants && active.length === 0 && (
        <EmptyState icon="leaf" title={t('cases.noActivePlants')} text={t('cases.noActivePlantsText')} action={<Link to="/plants/new" className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-leaf-700 px-4 font-semibold text-white"><Icon name="plus" />{t('plants.add')}</Link>} />
      )}
      {plants && active.length > 0 && (
        <Card className="space-y-6 p-5 sm:p-6">
          <Field label={t('cases.whichPlant')} hint={t('cases.whichPlantHint')}>
            <select className={inputCls} value={plantId} onChange={(e) => setPlantId(e.target.value)}>
              <option value="">{t('cases.choosePlant')}</option>
              {active.map((p) => <option key={p.id} value={p.id}>{p.name} — {speciesLabel(p.speciesId)}</option>)}
            </select>
          </Field>
          <UploadFlow submit={submit} submitLabel={t('cases.send')} onDone={done} disabled={!plantId} />
        </Card>
      )}
    </div>
  );
}
