import { useState } from 'react';
import { api, USE_MOCK } from '../api';
import { useI18n } from '../i18n/I18nProvider';
import { useAsync } from '../lib/useAsync';
import { formatDateTime, formatTime } from '../lib/dates';
import { FROST_MAX_C, HEAT_MIN_C } from '../lib/advisories';
import { Link } from '../router';
import { Badge, Button, Card, ErrorState, Notice, Skeleton } from './ui';
import Icon from './Icon';

const temp = (n, lang) => `${new Intl.NumberFormat(lang === 'en' ? 'en-GB' : 'tr-TR').format(n)}\u00a0°C`;

export function WeatherAttribution() {
  const { t } = useI18n();
  return (
    <div className="flex flex-wrap items-center gap-3 border-t border-stone-200 pt-4 text-xs text-stone-600 dark:border-stone-800 dark:text-stone-400">
      <div className="flex h-9 min-w-24 items-center justify-center rounded-lg border border-dashed border-stone-300 px-2 font-semibold text-stone-600 dark:border-stone-600 dark:text-stone-400" aria-label={t('weather.logoArea')}>
        OpenWeather
      </div>
      <span>
        Weather data provided by{' '}
        <a href="https://openweathermap.org/" target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-0.5 font-semibold text-leaf-800 underline underline-offset-2 dark:text-leaf-300">
          OpenWeather <Icon name="external" className="h-3 w-3" /><span className="sr-only">({t('common.newTab')})</span>
        </a>
      </span>
    </div>
  );
}

function AdvisoryCard({ a, data }) {
  const { t, lang } = useI18n();
  const frost = a.type === 'frost';
  return (
    <div className={`rounded-2xl border p-4 ${frost ? 'border-sky-200 bg-sky-50 dark:border-sky-900 dark:bg-sky-950/40' : 'border-coral-200 bg-coral-50 dark:border-coral-900 dark:bg-coral-950/40'}`}>
      <div className="flex items-start gap-3">
        <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl ${frost ? 'bg-sky-200 text-sky-900 dark:bg-sky-900 dark:text-sky-100' : 'bg-coral-200 text-coral-900 dark:bg-coral-900 dark:text-coral-100'}`}>
          <Icon name={frost ? 'snow' : 'thermo'} className="h-6 w-6" />
        </span>
        <div className="min-w-0 flex-1">
          <h3 className="font-bold text-stone-900 dark:text-white">{t(frost ? 'weather.frostTitle' : 'weather.heatTitle')}</h3>
          <p className="text-sm text-stone-700 dark:text-stone-300">
            {t(frost ? 'weather.frostLine' : 'weather.heatLine', { time: formatDateTime(a.at, lang), temp: temp(a.tempC, lang) })}
          </p>
          <p className="mt-2 text-sm text-stone-800 dark:text-stone-200"><strong>{t('weather.recommendation')}:</strong> {t(frost ? 'weather.frostAdvice' : 'weather.heatAdvice')}</p>
          {data.affectedPlants?.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-1.5" aria-label={t('weather.affected')}>
              {data.affectedPlants.map((n) => <Badge key={n} tone="gray" icon="leaf">{n}</Badge>)}
            </div>
          )}
          <p className="mt-2 text-xs text-stone-600 dark:text-stone-400">{t('weather.sourceLine', { source: data.source, time: formatDateTime(data.fetchedAt, lang) })}</p>
        </div>
      </div>
    </div>
  );
}

export default function WeatherPanel({ compact = false }) {
  const { t, lang } = useI18n();
  const { data, error, loading, reload, setData } = useAsync(() => api.getWeather(), []);
  const [refreshing, setRefreshing] = useState(false);
  const [refreshError, setRefreshError] = useState(null);

  const refresh = async () => {
    setRefreshing(true);
    setRefreshError(null);
    try {
      setData(await api.getWeather({ refresh: true }));
    } catch (e) {
      setRefreshError(e);
    } finally {
      setRefreshing(false);
    }
  };

  const unavailableReason = data?.state === 'unavailable'
    ? t(`weather.reason.${data.providerProblem && data.reason !== 'stale' ? data.providerProblem : data.reason || 'missing'}`)
    : null;

  return (
    <Card className="p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-lg font-bold"><Icon name="cloud" className="h-5 w-5 text-sky-700 dark:text-sky-300" />{t('weather.panelTitle')}</h2>
          <p className="text-sm text-stone-600 dark:text-stone-400">
            {data?.cityName ? t('weather.panelSub', { city: data.cityName }) : t('weather.panelSubNoCity')}
          </p>
        </div>
        {data && (data.state === 'ok' || data.state === 'unavailable') && (
          <Button size="sm" variant="secondary" icon="refresh" loading={refreshing} onClick={refresh}>{t('weather.refresh')}</Button>
        )}
      </div>

      <div className="mt-4 space-y-3" aria-live="polite" aria-busy={loading || refreshing}>
        {loading && !data && <div className="space-y-2"><Skeleton className="h-20 w-full rounded-2xl" /><Skeleton className="h-4 w-1/2" /></div>}
        {error && !data && <ErrorState error={error} onRetry={reload} compact />}
        {refreshError && <ErrorState error={refreshError} onRetry={refresh} compact />}

        {data?.state === 'no_city' && (
          <Notice tone="gray" icon="mapPin" title={t('weather.noCityTitle')} action={<Link to="/weather" className="inline-flex min-h-10 items-center gap-1 rounded-xl bg-leaf-700 px-3 text-sm font-semibold text-white hover:bg-leaf-800">{t('weather.chooseCity')}</Link>}>
            {t('weather.noCityText')}
          </Notice>
        )}
        {data?.state === 'no_outdoor' && (
          <Notice tone="gray" icon="home" title={t('weather.noOutdoorTitle')}>{t('weather.noOutdoorText')}</Notice>
        )}
        {data?.state === 'unavailable' && (
          <Notice tone="coral" icon="alert" title={t('weather.unavailableTitle')}>
            {unavailableReason} {t('weather.noCardsWhenUnavailable')}
          </Notice>
        )}
        {data?.state === 'ok' && (
          <>
            {data.providerProblem && data.fromCache && (
              <Notice tone="sky" icon="clock">{t('weather.usingCache', { min: data.ageMinutes })}</Notice>
            )}
            {data.advisories.length === 0 ? (
              <Notice tone="green" icon="check" title={t('weather.noRiskTitle')}>
                {t('weather.noRiskText', { frost: temp(FROST_MAX_C, lang), heat: temp(HEAT_MIN_C, lang) })}
              </Notice>
            ) : (
              data.advisories.map((a) => <AdvisoryCard key={a.type} a={a} data={data} />)
            )}
            {!compact && data.samples?.length > 0 && (
              <div>
                <h3 className="mb-2 text-sm font-semibold">{t('weather.next24')}</h3>
                <ol className="flex gap-2 overflow-x-auto pb-2">
                  {data.samples.map((s) => (
                    <li key={s.at} className={`flex min-w-16 flex-col items-center rounded-2xl border px-2 py-2 text-xs ${s.tempC <= FROST_MAX_C ? 'border-sky-300 bg-sky-50 dark:border-sky-800 dark:bg-sky-950/40' : s.tempC >= HEAT_MIN_C ? 'border-coral-300 bg-coral-50 dark:border-coral-800 dark:bg-coral-950/40' : 'border-stone-200 bg-white dark:border-stone-700 dark:bg-stone-800'}`}>
                      <span className="text-stone-600 dark:text-stone-400">{formatTime(s.at, lang)}</span>
                      <span className="mt-1 font-bold">{temp(s.tempC, lang)}</span>
                      {s.tempC <= FROST_MAX_C && <span className="mt-0.5 font-semibold text-sky-900 dark:text-sky-200">{t('weather.frostShort')}</span>}
                      {s.tempC >= HEAT_MIN_C && <span className="mt-0.5 font-semibold text-coral-900 dark:text-coral-200">{t('weather.heatShort')}</span>}
                    </li>
                  ))}
                </ol>
              </div>
            )}
            <p className="text-xs text-stone-600 dark:text-stone-400">
              {t('weather.fetchedLine', { source: data.source, time: formatDateTime(data.fetchedAt, lang), min: data.ageMinutes })}
            </p>
          </>
        )}
        {data && (data.state === 'ok' || data.state === 'unavailable') && USE_MOCK && (
          <p className="text-xs font-semibold text-amber-900 dark:text-amber-200"><Icon name="flask" className="mr-1 inline h-3.5 w-3.5" />{t('weather.demoData')}</p>
        )}
        {!compact && <WeatherAttribution />}
      </div>
    </Card>
  );
}
