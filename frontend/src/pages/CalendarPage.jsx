import { useMemo, useState } from 'react';
import { api } from '../api';
import { useI18n } from '../i18n/I18nProvider';
import { useAsync } from '../lib/useAsync';
import { projectCalendar } from '../lib/care';
import { formatDay, localeOf, monthGrid, todayLocal } from '../lib/dates';
import { Link } from '../router';
import { Card, EmptyState, ErrorState, IconButton, PageHeader, Skeleton } from '../components/ui';
import { CareIcon, LocationBadge } from '../components/plant';

const TYPE_TONE = {
  water: 'bg-sky-100 text-sky-900 dark:bg-sky-900/60 dark:text-sky-100',
  fertilize: 'bg-leaf-100 text-leaf-900 dark:bg-leaf-900/60 dark:text-leaf-100',
  repot: 'bg-sun-200 text-amber-950 dark:bg-amber-900/60 dark:text-amber-100',
};

export default function CalendarPage() {
  const { t, tn, lang } = useI18n();
  const today = todayLocal();
  const [ym, setYm] = useState(() => ({ y: Number(today.slice(0, 4)), m: Number(today.slice(5, 7)) }));
  const [selected, setSelected] = useState(today);
  const { data: plants, error, loading, reload } = useAsync(() => api.listPlants(), []);

  const days = useMemo(() => monthGrid(ym.y, ym.m), [ym]);
  const entries = useMemo(() => (plants ? projectCalendar(plants, days[0], days[41]) : []), [plants, days]);
  const byDay = useMemo(() => {
    const map = {};
    entries.forEach((e) => { (map[e.date] ||= []).push(e); });
    return map;
  }, [entries]);

  const move = (delta) => setYm(({ y, m }) => {
    const d = new Date(Date.UTC(y, m - 1 + delta, 1));
    return { y: d.getUTCFullYear(), m: d.getUTCMonth() + 1 };
  });

  const monthLabel = new Date(Date.UTC(ym.y, ym.m - 1, 15)).toLocaleDateString(localeOf(lang), { month: 'long', year: 'numeric', timeZone: 'UTC' });
  const weekdays = Array.from({ length: 7 }, (_, i) => new Date(Date.UTC(2024, 0, 1 + i)).toLocaleDateString(localeOf(lang), { weekday: 'short', timeZone: 'UTC' }));
  const list = byDay[selected] || [];
  const activeCount = (plants || []).filter((p) => !p.archived).length;

  return (
    <div>
      <PageHeader title={t('calendar.title')} subtitle={t('calendar.subtitle')} />
      {error && <ErrorState error={error} onRetry={reload} />}
      {plants && activeCount === 0 ? (
        <EmptyState icon="calendar" title={t('calendar.emptyTitle')} text={t('calendar.emptyText')} />
      ) : (
        <div className="grid gap-6 lg:grid-cols-3 *:min-w-0">
          <Card className="p-3 sm:p-5 lg:col-span-2">
            <div className="mb-4 flex items-center justify-between">
              <IconButton icon="chevronLeft" label={t('calendar.prev')} onClick={() => move(-1)} />
              <h2 className="text-lg font-bold capitalize" aria-live="polite">{monthLabel}</h2>
              <IconButton icon="chevronRight" label={t('calendar.next')} onClick={() => move(1)} />
            </div>
            {loading && !plants ? <Skeleton className="h-80 w-full" /> : (
              <div className="grid grid-cols-7 gap-1">
                {weekdays.map((w) => <div key={w} aria-hidden="true" className="pb-1 text-center text-xs font-semibold uppercase text-stone-600 dark:text-stone-400">{w}</div>)}
                {days.map((d) => {
                  const inMonth = Number(d.slice(5, 7)) === ym.m;
                  const items = byDay[d] || [];
                  const counts = items.reduce((acc, e) => ({ ...acc, [e.type]: (acc[e.type] || 0) + 1 }), {});
                  const isToday = d === today;
                  const isSel = d === selected;
                  const label = `${formatDay(d, lang, { weekday: 'long', day: 'numeric', month: 'long' })}: ${items.length ? tn('calendar.tasks', items.length) : t('calendar.noTasks')}`;
                  return (
                    <button
                      key={d}
                      type="button"
                      aria-pressed={isSel}
                      aria-label={label}
                      onClick={() => setSelected(d)}
                      className={`flex min-h-14 min-w-0 flex-col items-center gap-1 overflow-hidden rounded-xl p-1 text-sm transition sm:min-h-20 ${isSel ? 'bg-leaf-700 text-white' : isToday ? 'bg-leaf-50 ring-2 ring-leaf-600 dark:bg-leaf-950/50' : 'hover:bg-stone-100 dark:hover:bg-stone-800'} ${inMonth ? '' : 'opacity-45'}`}
                    >
                      <span className={isToday ? 'font-extrabold' : 'font-medium'}>{Number(d.slice(8))}</span>
                      <span className="flex max-w-full flex-wrap justify-center gap-0.5" aria-hidden="true">
                        {Object.entries(counts).map(([type, n]) => (
                          <span key={type} className={`inline-flex items-center gap-0.5 rounded-full px-1 text-[10px] font-bold ${isSel ? 'bg-white/25 text-white' : TYPE_TONE[type]}`}>
                            <CareIcon type={type} className="h-3 w-3" />{n > 1 ? n : ''}
                          </span>
                        ))}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
            <div className="mt-4 flex flex-wrap gap-3 text-xs text-stone-700 dark:text-stone-300">
              {['water', 'fertilize', 'repot'].map((type) => (
                <span key={type} className="inline-flex items-center gap-1.5"><span className={`inline-flex h-6 w-6 items-center justify-center rounded-full ${TYPE_TONE[type]}`}><CareIcon type={type} className="h-3.5 w-3.5" /></span>{t(`care.event.${type}`)}</span>
              ))}
            </div>
          </Card>

          <Card className="p-5">
            <h2 className="text-lg font-bold">{selected === today ? t('calendar.today') : formatDay(selected, lang, { weekday: 'long', day: 'numeric', month: 'long' })}</h2>
            <p className="mb-4 text-sm text-stone-600 dark:text-stone-400">{list.length ? tn('calendar.tasks', list.length) : t('calendar.noTasks')}</p>
            <ul className="space-y-2">
              {list.map((e) => (
                <li key={`${e.plant.id}-${e.type}`}>
                  <Link to={`/plants/${e.plant.id}`} className="flex items-center gap-3 rounded-2xl border border-stone-200 p-3 hover:bg-stone-50 dark:border-stone-700 dark:hover:bg-stone-800">
                    <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${TYPE_TONE[e.type]}`}><CareIcon type={e.type} /></span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-semibold">{e.plant.name}</span>
                      <span className="block text-xs text-stone-600 dark:text-stone-400">{t(`care.event.${e.type}`)}{e.overdue ? ` · ${t('calendar.overdue')}` : ''}</span>
                    </span>
                    <LocationBadge location={e.plant.location} />
                  </Link>
                </li>
              ))}
            </ul>
            <p className="mt-4 text-xs text-stone-600 dark:text-stone-400">{t('calendar.note')}</p>
          </Card>
        </div>
      )}
    </div>
  );
}
