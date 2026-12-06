import { api } from '../api';
import { useI18n } from '../i18n/I18nProvider';
import { useAuth } from '../context/AuthContext';
import { useAsync } from '../lib/useAsync';
import { dueTasks } from '../lib/care';
import { formatDay, todayLocal } from '../lib/dates';
import { Link } from '../router';
import { Card, EmptyState, ErrorState, PageHeader, SkeletonList } from '../components/ui';
import { CareButton, DueBadge, LocationBadge, PlantThumb } from '../components/plant';
import WeatherPanel from '../components/WeatherPanel';
import Icon from '../components/Icon';

function QuickLink({ to, icon, label, tone }) {
  return (
    <Link to={to} className={`flex min-h-20 flex-col justify-between rounded-3xl p-4 font-semibold transition hover:-translate-y-0.5 hover:shadow-md ${tone}`}>
      <Icon name={icon} className="h-6 w-6" />
      <span className="text-sm">{label}</span>
    </Link>
  );
}

export default function Dashboard() {
  const { t, lang } = useI18n();
  const { user } = useAuth();
  const { data: plants, error, loading, reload, setData } = useAsync(() => api.listPlants(), []);

  const active = (plants || []).filter((p) => !p.archived);
  const tasks = dueTasks(active);
  const update = (p) => setData((list) => list.map((x) => (x.id === p.id ? p : x)));

  return (
    <div className="space-y-6">
      <PageHeader
        title={t('dashboard.hello', { name: user.displayName })}
        subtitle={formatDay(todayLocal(), lang, { weekday: 'long', day: 'numeric', month: 'long' })}
      />

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <QuickLink to="/plants/new" icon="plus" label={t('dashboard.addPlant')} tone="bg-leaf-700 text-white" />
        <QuickLink to="/cases/new" icon="camera" label={t('dashboard.scanLeaf')} tone="bg-coral-100 text-coral-950 dark:bg-coral-900/50 dark:text-coral-50" />
        <QuickLink to="/calendar" icon="calendar" label={t('dashboard.calendar')} tone="bg-sky-100 text-sky-950 dark:bg-sky-900/50 dark:text-sky-50" />
        <QuickLink to="/weather" icon="cloud" label={t('dashboard.weather')} tone="bg-sun-200 text-stone-900 dark:bg-amber-900/50 dark:text-amber-50" />
      </div>

      <div className="grid gap-6 lg:grid-cols-5">
        <section className="lg:col-span-3" aria-labelledby="due-title">
          <Card className="p-5">
            <div className="mb-4 flex items-center justify-between gap-2">
              <h2 id="due-title" className="text-lg font-bold">{t('dashboard.dueTitle')}</h2>
              {plants && <span className="text-sm text-stone-600 dark:text-stone-400">{t('dashboard.activePlants', { n: active.length })}</span>}
            </div>
            {loading && !plants && <SkeletonList rows={3} />}
            {error && <ErrorState error={error} onRetry={reload} />}
            {plants && active.length === 0 && (
              <EmptyState icon="leaf" title={t('plants.emptyTitle')} text={t('plants.emptyText')} action={<Link to="/plants/new" className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-leaf-700 px-4 font-semibold text-white hover:bg-leaf-800"><Icon name="plus" />{t('plants.add')}</Link>} />
            )}
            {plants && active.length > 0 && tasks.length === 0 && (
              <div className="flex flex-col items-center rounded-2xl bg-leaf-50 px-4 py-8 text-center dark:bg-leaf-950/40">
                <span className="mb-2 flex h-12 w-12 items-center justify-center rounded-2xl bg-leaf-200 text-leaf-900 dark:bg-leaf-800 dark:text-leaf-100"><Icon name="check" className="h-6 w-6" /></span>
                <p className="font-semibold">{t('dashboard.allDone')}</p>
                <p className="text-sm text-stone-600 dark:text-stone-400">{t('dashboard.allDoneText')}</p>
              </div>
            )}
            {tasks.length > 0 && (
              <ul className="divide-y divide-stone-100 dark:divide-stone-800">
                {tasks.map((task) => (
                  <li key={`${task.plant.id}-${task.type}`} className="flex flex-col gap-3 py-3 sm:flex-row sm:items-center">
                    <Link to={`/plants/${task.plant.id}`} className="flex min-w-0 flex-1 items-center gap-3 rounded-xl">
                      <PlantThumb plant={task.plant} className="h-12 w-12" />
                      <div className="min-w-0">
                        <div className="truncate font-semibold">{task.plant.name}</div>
                        <div className="mt-1 flex flex-wrap gap-1.5">
                          <DueBadge due={task.due} type={task.type} />
                          <LocationBadge location={task.plant.location} />
                        </div>
                      </div>
                    </Link>
                    <CareButton plant={task.plant} type={task.type} onDone={update} />
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </section>
        <section className="lg:col-span-2" aria-label={t('weather.panelTitle')}>
          <WeatherPanel compact />
        </section>
      </div>
    </div>
  );
}
