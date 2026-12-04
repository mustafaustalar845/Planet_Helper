import { useState } from 'react';
import { api } from '../api';
import { useI18n } from '../i18n/I18nProvider';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { useConfirm } from '../context/ConfirmContext';
import { CITIES, cityById } from '../lib/cities';
import { errMsg } from '../lib/errorText';
import { FROST_MAX_C, HEAT_MIN_C } from '../lib/advisories';
import { Button, Card, PageHeader, inputCls } from '../components/ui';
import WeatherPanel from '../components/WeatherPanel';
import Icon from '../components/Icon';

export function CityPicker({ onChanged }) {
  const { t } = useI18n();
  const { user, setUser } = useAuth();
  const notify = useToast();
  const confirm = useConfirm();
  const [cityId, setCityId] = useState(user.cityId || '');
  const [busy, setBusy] = useState(false);
  const current = cityById(user.cityId);

  const save = async (value) => {
    setBusy(true);
    try {
      const u = await api.updateProfile({ cityId: value });
      setUser(u);
      setCityId(u.cityId || '');
      notify(value ? t('weather.citySaved', { city: cityById(value).name }) : t('weather.cityRemoved'));
      onChanged?.();
    } catch (e) {
      notify(errMsg(t, e), 'error');
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    const ok = await confirm({ title: t('weather.removeCityTitle'), body: t('weather.removeCityBody'), confirmLabel: t('weather.removeCity'), danger: true });
    if (ok) save(null);
  };

  return (
    <div>
      <p className="mb-3 text-sm text-stone-700 dark:text-stone-300">
        {current ? t('weather.currentCity', { city: current.name }) : t('weather.noCitySelected')}
      </p>
      <div className="flex flex-col gap-2 sm:flex-row">
        <label htmlFor="city" className="sr-only">{t('weather.city')}</label>
        <select id="city" className={`${inputCls} sm:max-w-xs`} value={cityId} onChange={(e) => setCityId(e.target.value)}>
          <option value="">{t('weather.selectCity')}</option>
          {CITIES.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
        <Button icon="check" loading={busy} disabled={!cityId || cityId === user.cityId} onClick={() => save(cityId)}>
          {current ? t('weather.changeCity') : t('weather.saveCity')}
        </Button>
        {current && <Button variant="secondary" icon="trash" disabled={busy} onClick={remove}>{t('weather.removeCity')}</Button>}
      </div>
      <p className="mt-2 flex items-center gap-1.5 text-xs text-stone-600 dark:text-stone-400"><Icon name="lock" className="h-3.5 w-3.5" />{t('weather.noDeviceLocation')}</p>
    </div>
  );
}

export default function WeatherPage() {
  const { t, lang } = useI18n();
  const [version, setVersion] = useState(0);
  const fmt = (n) => `${new Intl.NumberFormat(lang === 'en' ? 'en-GB' : 'tr-TR').format(n)}\u00a0°C`;
  return (
    <div className="space-y-6">
      <PageHeader title={t('weather.title')} subtitle={t('weather.subtitle', { frost: fmt(FROST_MAX_C), heat: fmt(HEAT_MIN_C) })} />
      <Card className="p-5">
        <h2 className="mb-3 flex items-center gap-2 text-lg font-bold"><Icon name="mapPin" className="h-5 w-5" />{t('weather.city')}</h2>
        <CityPicker onChanged={() => setVersion((v) => v + 1)} />
      </Card>
      <WeatherPanel key={version} />
    </div>
  );
}
