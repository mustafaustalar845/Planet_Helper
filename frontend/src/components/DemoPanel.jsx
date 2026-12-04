// Demo control panel (only in mock mode). Lets testers switch weather and
// model states, simulate network problems, expire the session and move the clock.
import { useEffect, useState } from 'react';
import { api, onApiEvent, USE_MOCK } from '../api';
import { useI18n } from '../i18n/I18nProvider';
import { useConfirm } from '../context/ConfirmContext';
import { useToast } from '../context/ToastContext';
import { useRouter } from '../router';
import { Badge, Button, Modal, Notice, Segmented, Toggle, inputCls } from './ui';
import Icon from './Icon';

export function DemoButton({ className = '' }) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  if (!USE_MOCK) return null;
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={`tap inline-flex h-10 items-center gap-1.5 rounded-xl bg-sun-300 px-3 text-sm font-bold text-stone-900 hover:bg-sun-400 ${className}`}
      >
        <Icon name="flask" className="h-[18px] w-[18px]" />
        {t('demo.button')}
      </button>
      <DemoPanel open={open} onClose={() => setOpen(false)} />
    </>
  );
}

function Section({ title, children }) {
  return (
    <section className="border-t border-stone-200 py-4 first:border-t-0 first:pt-0 dark:border-stone-800">
      <h3 className="mb-2 text-sm font-bold text-stone-900 dark:text-white">{title}</h3>
      {children}
    </section>
  );
}

export function DemoPanel({ open, onClose }) {
  const { t } = useI18n();
  const confirm = useConfirm();
  const notify = useToast();
  const { navigate } = useRouter();
  const [demo, setDemoState] = useState(() => api.demo?.get());
  const [info, setInfo] = useState({ purgeQueue: 0, clockOffsetH: 0 });

  useEffect(() => {
    if (!open || !api.demo) return undefined;
    setDemoState(api.demo.get());
    api.demo.info().then(setInfo);
    const off1 = onApiEvent('demo', setDemoState);
    const off2 = onApiEvent('clock', () => api.demo.info().then(setInfo));
    return () => {
      off1();
      off2();
    };
  }, [open]);

  if (!api.demo || !demo) return null;
  const set = (patch) => setDemoState(api.demo.set(patch));

  const reset = async () => {
    const ok = await confirm({ title: t('demo.resetTitle'), body: t('demo.resetBody'), confirmLabel: t('demo.reset'), danger: true });
    if (!ok) return;
    api.demo.resetAll();
    window.location.assign('/login');
  };

  return (
    <Modal open={open} onClose={onClose} title={t('demo.title')} size="lg">
      <Notice tone="sun" icon="flask" className="mb-4">{t('demo.intro')}</Notice>

      <Section title={t('demo.weather')}>
        <label className="sr-only" htmlFor="demo-weather">{t('demo.weather')}</label>
        <select id="demo-weather" className={inputCls} value={demo.weatherMode} onChange={(e) => set({ weatherMode: e.target.value })}>
          {['normal', 'frost', 'heat', 'both', 'slow', 'error'].map((m) => <option key={m} value={m}>{t(`demo.weatherModes.${m}`)}</option>)}
        </select>
        <p className="mt-1.5 text-xs text-stone-600 dark:text-stone-400">{t('demo.weatherHint')}</p>
      </Section>

      <Section title={t('demo.model')}>
        <Segmented
          label={t('demo.model')}
          value={demo.modelMode}
          onChange={(v) => set({ modelMode: v })}
          options={[{ value: 'off', label: t('demo.modelOff') }, { value: 'test', label: t('demo.modelTest') }]}
        />
        {demo.modelMode === 'test' && (
          <div className="mt-3">
            <Segmented
              label={t('demo.modelResult')}
              value={demo.modelResult}
              onChange={(v) => set({ modelResult: v })}
              options={[{ value: 'adequate', label: t('demo.resultAdequate') }, { value: 'inadequate', label: t('demo.resultInadequate') }]}
            />
          </div>
        )}
        <p className="mt-2 text-xs text-stone-600 dark:text-stone-400">{t('demo.modelHint')}</p>
        <div className="mt-3">
          <Segmented
            label={t('demo.imageQuality')}
            value={demo.imageQuality}
            onChange={(v) => set({ imageQuality: v })}
            options={[{ value: 'auto', label: t('demo.qualityAuto') }, { value: 'unusable', label: t('demo.qualityBad') }]}
          />
        </div>
      </Section>

      <Section title={t('demo.features')}>
        <Toggle checked={demo.expertEnabled} onChange={(v) => set({ expertEnabled: v })} label={t('demo.expertQueue')} description={t('demo.expertQueueHint')} />
        <Toggle checked={demo.swapEnabled} onChange={(v) => set({ swapEnabled: v })} label={t('demo.swapPreview')} description={t('demo.swapPreviewHint')} />
      </Section>

      <Section title={t('demo.network')}>
        <Toggle checked={demo.offline} onChange={(v) => set({ offline: v })} label={t('demo.offline')} description={t('demo.offlineHint')} />
        <Toggle checked={demo.dropNext} onChange={(v) => set({ dropNext: v })} label={t('demo.dropNext')} description={t('demo.dropNextHint')} />
      </Section>

      <Section title={t('demo.sessionClock')}>
        <div className="flex flex-wrap items-center gap-2">
          <Button size="sm" variant="secondary" icon="lock" onClick={() => { api.demo.expireSession(); notify(t('demo.sessionExpired')); }}>{t('demo.expireSession')}</Button>
          <Button size="sm" variant="secondary" icon="clock" onClick={() => api.demo.advanceClock(3)}>+3 {t('demo.hours')}</Button>
          <Button size="sm" variant="secondary" icon="clock" onClick={() => api.demo.advanceClock(24)}>+24 {t('demo.hours')}</Button>
          <Button size="sm" variant="ghost" onClick={() => api.demo.resetClock()}>{t('demo.resetClock')}</Button>
        </div>
        <div className="mt-2 flex flex-wrap gap-2">
          <Badge tone="sky" icon="clock">{t('demo.clockOffset', { h: info.clockOffsetH })}</Badge>
          <Badge tone="gray" icon="trash">{t('demo.purgeQueue', { n: info.purgeQueue })}</Badge>
        </div>
      </Section>

      <Section title={t('demo.accessTests')}>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="secondary" onClick={() => { onClose(); navigate('/plants/p_lavender'); }}>{t('demo.otherPlant')}</Button>
          <Button size="sm" variant="secondary" onClick={() => { onClose(); navigate('/expert/cases/c_aloe_private'); }}>{t('demo.privateCase')}</Button>
        </div>
      </Section>

      <Section title={t('demo.data')}>
        <Button size="sm" variant="danger" icon="refresh" onClick={reset}>{t('demo.reset')}</Button>
      </Section>
    </Modal>
  );
}
