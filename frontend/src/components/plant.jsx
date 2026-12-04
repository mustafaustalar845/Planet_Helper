import { useRef, useState } from 'react';
import { api } from '../api';
import { useI18n } from '../i18n/I18nProvider';
import { useToast } from '../context/ToastContext';
import { Badge, Button, PrivatePhoto } from './ui';
import Icon from './Icon';
import { uuid } from '../lib/id';
import { dueStatus } from '../lib/care';
import { speciesName, UNKNOWN_SPECIES } from '../lib/species';
import { errMsg } from '../lib/errorText';

export function useSpeciesLabel() {
  const { lang, t } = useI18n();
  return (id) => (id === UNKNOWN_SPECIES || !id ? t('plants.speciesUnknown') : speciesName(id, lang) || t('plants.speciesUnknown'));
}

export function LocationBadge({ location }) {
  const { t } = useI18n();
  return location === 'outdoor'
    ? <Badge tone="sun" icon="sun">{t('plants.outdoor')}</Badge>
    : <Badge tone="sky" icon="home">{t('plants.indoor')}</Badge>;
}

export function DueBadge({ due, type = 'water' }) {
  const { t, tn } = useI18n();
  const s = dueStatus(due);
  const what = t(`care.short.${type}`);
  if (s.status === 'overdue') return <Badge tone="coral" icon="alert">{what}: {tn('care.overdueBy', -s.days)}</Badge>;
  if (s.status === 'today') return <Badge tone="sun" icon={type === 'water' ? 'droplet' : type === 'fertilize' ? 'sprout' : 'pot'}>{what}: {t('care.today')}</Badge>;
  return <Badge tone="green" icon="clock">{what}: {tn('care.inDays', s.days)}</Badge>;
}

export function PlantThumb({ plant, className = 'h-14 w-14' }) {
  const { t } = useI18n();
  if (plant.hasPhoto) {
    return <PrivatePhoto load={() => api.getPlantPhoto(plant.id)} alt={t('plants.photoAlt', { name: plant.name })} className={`shrink-0 rounded-2xl ${className}`} deps={[plant.id, plant.updatedAt]} />;
  }
  const palette = ['from-leaf-300 to-leaf-500', 'from-sun-200 to-sun-400', 'from-sky-200 to-sky-400', 'from-coral-200 to-coral-400'];
  const tone = palette[(plant.name.charCodeAt(0) || 0) % palette.length];
  return (
    <div className={`flex shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br ${tone} text-xl font-extrabold text-stone-900/80 ${className}`} aria-hidden="true">
      {plant.name.slice(0, 1).toUpperCase()}
    </div>
  );
}

const CARE_ICON = { water: 'droplet', fertilize: 'sprout', repot: 'pot' };

/**
 * Logs a care event. The idempotency key is kept until the request succeeds,
 * so a retry after a lost response never records the event twice (FR-04).
 */
export function CareButton({ plant, type = 'water', onDone, size = 'sm', variant = 'primary', className = '' }) {
  const { t } = useI18n();
  const notify = useToast();
  const keyRef = useRef(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  const run = async () => {
    if (!keyRef.current) keyRef.current = uuid();
    setBusy(true);
    setError(null);
    try {
      const res = await api.logCare(plant.id, { type, idempotencyKey: keyRef.current });
      keyRef.current = null;
      notify(t(`care.done.${type}`, { name: plant.name }));
      onDone?.(res.plant, res.event);
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className={`flex flex-col items-end gap-1 ${className}`}>
      <Button size={size} variant={error ? 'secondary' : variant} icon={error ? 'refresh' : CARE_ICON[type]} loading={busy} onClick={run} disabled={plant.archived}>
        {error ? t('common.retry') : t(`care.action.${type}`)}
      </Button>
      {error && <p role="alert" className="max-w-[16rem] text-right text-xs font-medium text-coral-800 dark:text-coral-300">{errMsg(t, error)}</p>}
    </div>
  );
}

export function IntervalSource({ source }) {
  const { t } = useI18n();
  return source === 'suggested'
    ? <Badge tone="violet" icon="leaf">{t('plants.sourceSuggested')}</Badge>
    : <Badge tone="gray" icon="edit">{t('plants.sourceManual')}</Badge>;
}

export function CareIcon({ type, className = 'h-4 w-4' }) {
  return <Icon name={CARE_ICON[type]} className={className} />;
}
