import { useState } from 'react';
import { api } from '../../api';
import { useI18n } from '../../i18n/I18nProvider';
import { useToast } from '../../context/ToastContext';
import { useConfirm } from '../../context/ConfirmContext';
import { useAsync } from '../../lib/useAsync';
import { fertilizeDue, repotDue, wateringDue } from '../../lib/care';
import { formatDateTime, formatDay } from '../../lib/dates';
import { errMsg } from '../../lib/errorText';
import { Link, useRouter } from '../../router';
import { Badge, Button, Card, ErrorState, Notice, Skeleton, SkeletonList } from '../../components/ui';
import { CareButton, CareIcon, DueBadge, IntervalSource, LocationBadge, PlantThumb, useSpeciesLabel } from '../../components/plant';
import Icon from '../../components/Icon';
import { NotFound } from '../../components/StatusPages';
import { OutcomeBadge, ReviewBadge } from '../cases/caseUi';

function ScheduleRow({ type, due, every }) {
  const { t, lang } = useI18n();
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-stone-50 p-3 dark:bg-stone-800/60">
      <div className="flex items-center gap-3">
        <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-white text-leaf-800 shadow-sm dark:bg-stone-900 dark:text-leaf-300"><CareIcon type={type} className="h-5 w-5" /></span>
        <div>
          <div className="text-sm font-semibold">{t(`care.next.${type}`)}</div>
          <div className="text-sm text-stone-600 dark:text-stone-400">{formatDay(due, lang, { weekday: 'short', day: 'numeric', month: 'long' })} · {every}</div>
        </div>
      </div>
      <DueBadge due={due} type={type} />
    </div>
  );
}

export default function PlantDetail({ id }) {
  const { t, tn, lang } = useI18n();
  const notify = useToast();
  const confirm = useConfirm();
  const { navigate } = useRouter();
  const speciesLabel = useSpeciesLabel();
  const plantQ = useAsync(() => api.getPlant(id), [id]);
  const eventsQ = useAsync(() => api.listCareEvents(id), [id]);
  const casesQ = useAsync(() => api.listCases(), [id]);
  const [busy, setBusy] = useState(false);

  if (plantQ.error?.code === 'not_found') return <NotFound />;
  if (plantQ.error) return <ErrorState error={plantQ.error} onRetry={plantQ.reload} />;
  if (!plantQ.data) {
    return <div className="space-y-4"><Skeleton className="h-32 w-full rounded-3xl" /><Skeleton className="h-48 w-full rounded-3xl" /></div>;
  }
  const p = plantQ.data;
  const cases = (casesQ.data || []).filter((c) => c.plantId === p.id);

  const onCare = (updated) => {
    plantQ.setData(updated);
    eventsQ.reload();
  };

  const archive = async () => {
    const ok = await confirm({ title: t('plants.archiveTitle', { name: p.name }), body: t('plants.archiveBody'), confirmLabel: t('plants.archive') });
    if (!ok) return;
    setBusy(true);
    try {
      plantQ.setData(await api.archivePlant(p.id));
      notify(t('plants.archivedToast', { name: p.name }));
    } catch (e) {
      notify(errMsg(t, e), 'error');
    } finally {
      setBusy(false);
    }
  };

  const restore = async () => {
    setBusy(true);
    try {
      plantQ.setData(await api.restorePlant(p.id));
      notify(t('plants.restoredToast', { name: p.name }));
    } catch (e) {
      notify(errMsg(t, e), 'error');
    } finally {
      setBusy(false);
    }
  };

  const fDue = fertilizeDue(p);
  const rDue = repotDue(p);

  return (
    <div className="space-y-6">
      <Link to="/plants" className="inline-flex items-center gap-1 text-sm font-semibold text-stone-600 hover:text-stone-900 dark:text-stone-400 dark:hover:text-white">
        <Icon name="chevronLeft" className="h-4 w-4" /> {t('plants.title')}
      </Link>

      <Card className="overflow-hidden">
        <div className="flex flex-col gap-5 p-5 sm:flex-row sm:items-center sm:p-6">
          <PlantThumb plant={p} className="h-24 w-24 sm:h-28 sm:w-28" />
          <div className="min-w-0 flex-1">
            <h1 className="break-words text-2xl font-bold sm:text-3xl" tabIndex={-1} data-page-title>{p.name}</h1>
            <p className="text-stone-600 dark:text-stone-400">{speciesLabel(p.speciesId)}</p>
            <div className="mt-3 flex flex-wrap gap-1.5">
              <LocationBadge location={p.location} />
              {p.archived && <Badge tone="gray" icon="archive">{t('plants.archived')}</Badge>}
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" icon="edit" onClick={() => navigate(`/plants/${p.id}/edit`)}>{t('common.edit')}</Button>
            {p.archived
              ? <Button variant="secondary" icon="restore" loading={busy} onClick={restore}>{t('plants.restore')}</Button>
              : <Button variant="secondary" icon="archive" loading={busy} onClick={archive}>{t('plants.archive')}</Button>}
          </div>
        </div>
        {p.note && <p className="border-t border-stone-100 px-6 py-4 text-sm text-stone-700 dark:border-stone-800 dark:text-stone-300"><strong>{t('plants.note')}:</strong> {p.note}</p>}
      </Card>

      {p.archived && <Notice tone="gray" icon="archive">{t('plants.archivedNotice')}</Notice>}

      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="p-5">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg font-bold">{t('plants.careTitle')}</h2>
            <IntervalSource source={p.intervalSource} />
          </div>
          {!p.archived ? (
            <div className="space-y-3">
              <ScheduleRow type="water" due={wateringDue(p)} every={tn('plants.everyDays', p.wateringIntervalDays)} />
              {fDue && <ScheduleRow type="fertilize" due={fDue} every={tn('plants.everyDays', p.fertilizeEveryDays)} />}
              {rDue && <ScheduleRow type="repot" due={rDue} every={tn('plants.everyMonths', p.repotEveryMonths)} />}
              <p className="text-xs text-stone-600 dark:text-stone-400">{t('plants.dueRule')}</p>
              <div className="flex flex-wrap justify-end gap-2 pt-2">
                <CareButton plant={p} type="water" size="md" onDone={onCare} />
                {p.fertilizeEveryDays && <CareButton plant={p} type="fertilize" size="md" variant="secondary" onDone={onCare} />}
                {p.repotEveryMonths && <CareButton plant={p} type="repot" size="md" variant="secondary" onDone={onCare} />}
              </div>
            </div>
          ) : (
            <p className="text-sm text-stone-600 dark:text-stone-400">{t('plants.archivedNoCare')}</p>
          )}
        </Card>

        <Card className="p-5">
          <h2 className="mb-4 text-lg font-bold">{t('plants.historyTitle')}</h2>
          {eventsQ.loading && !eventsQ.data && <SkeletonList rows={3} />}
          {eventsQ.error && <ErrorState error={eventsQ.error} onRetry={eventsQ.reload} compact />}
          {eventsQ.data && eventsQ.data.length === 0 && <p className="text-sm text-stone-600 dark:text-stone-400">{t('plants.historyEmpty')}</p>}
          {eventsQ.data && eventsQ.data.length > 0 && (
            <ol className="space-y-2">
              {eventsQ.data.slice(0, 12).map((ev) => (
                <li key={ev.id} className="flex items-center gap-3 text-sm">
                  <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-sky-50 text-sky-800 dark:bg-sky-950/50 dark:text-sky-200"><CareIcon type={ev.type} /></span>
                  <span className="flex-1 font-medium">{t(`care.event.${ev.type}`)}</span>
                  <time className="text-stone-600 dark:text-stone-400" dateTime={new Date(ev.at).toISOString()}>{formatDateTime(ev.at, lang)}</time>
                </li>
              ))}
            </ol>
          )}
        </Card>
      </div>

      <Card className="p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-bold">{t('plants.casesTitle')}</h2>
          {!p.archived && (
            <Link to={`/cases/new?plant=${p.id}`} className="inline-flex min-h-10 items-center gap-2 rounded-xl bg-coral-100 px-3 text-sm font-semibold text-coral-950 hover:bg-coral-200 dark:bg-coral-900/50 dark:text-coral-50">
              <Icon name="camera" className="h-4 w-4" /> {t('cases.newScan')}
            </Link>
          )}
        </div>
        {casesQ.error && <ErrorState error={casesQ.error} onRetry={casesQ.reload} compact />}
        {casesQ.data && cases.length === 0 && <p className="text-sm text-stone-600 dark:text-stone-400">{t('plants.noCases')}</p>}
        {cases.length > 0 && (
          <ul className="divide-y divide-stone-100 dark:divide-stone-800">
            {cases.map((c) => (
              <li key={c.id}>
                <Link to={`/cases/${c.id}`} className="flex flex-wrap items-center justify-between gap-2 py-3 hover:opacity-90">
                  <span className="text-sm font-medium">{formatDateTime(c.createdAt, lang)}</span>
                  <span className="flex flex-wrap gap-1.5"><OutcomeBadge code={c.outcome?.code} /><ReviewBadge status={c.review.status} /></span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
