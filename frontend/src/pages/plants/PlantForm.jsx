import { useEffect, useState } from 'react';
import { api } from '../../api';
import { useI18n } from '../../i18n/I18nProvider';
import { useToast } from '../../context/ToastContext';
import { useRouter, Link } from '../../router';
import { SPECIES, speciesById, UNKNOWN_SPECIES } from '../../lib/species';
import { validateInterval } from '../../lib/care';
import { errMsg, fieldErrors } from '../../lib/errorText';
import { Button, Card, ErrorState, Field, Notice, PageHeader, Skeleton, inputCls } from '../../components/ui';
import { IntervalSource } from '../../components/plant';
import PhotoPicker from '../../components/PhotoPicker';
import Icon from '../../components/Icon';
import { NotFound } from '../../components/StatusPages';

const EMPTY = {
  name: '', speciesId: UNKNOWN_SPECIES, location: 'indoor',
  wateringIntervalDays: '', intervalSource: 'manual',
  fertilizeEveryDays: '', repotEveryMonths: '', note: '',
};

export default function PlantForm({ id }) {
  const { t, lang } = useI18n();
  const notify = useToast();
  const { navigate } = useRouter();
  const editing = !!id;
  const [form, setForm] = useState(EMPTY);
  const [loadState, setLoadState] = useState({ loading: editing, error: null });
  const [existingPhoto, setExistingPhoto] = useState(null);
  const [removePhoto, setRemovePhoto] = useState(false);
  const [photo, setPhoto] = useState(null);
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState(null);
  const [busy, setBusy] = useState(false);

  const load = () => {
    if (!editing) return;
    setLoadState({ loading: true, error: null });
    api.getPlant(id).then((p) => {
      setForm({
        name: p.name, speciesId: p.speciesId, location: p.location,
        wateringIntervalDays: String(p.wateringIntervalDays), intervalSource: p.intervalSource,
        fertilizeEveryDays: p.fertilizeEveryDays ? String(p.fertilizeEveryDays) : '',
        repotEveryMonths: p.repotEveryMonths ? String(p.repotEveryMonths) : '', note: p.note || '',
      });
      setLoadState({ loading: false, error: null });
      if (p.hasPhoto) api.getPlantPhoto(id).then(setExistingPhoto).catch(() => {});
    }).catch((e) => setLoadState({ loading: false, error: e }));
  };
  useEffect(load, [id]); // eslint-disable-line react-hooks/exhaustive-deps

  const species = speciesById(form.speciesId);
  const suggestion = species?.water || null;

  const setSpecies = (speciesId) => {
    const s = speciesById(speciesId);
    setForm((f) => {
      // A suggestion only fills the field while the user has not typed a value (FR-03).
      if (s && (f.intervalSource === 'suggested' || !f.wateringIntervalDays)) {
        return { ...f, speciesId, wateringIntervalDays: String(s.water), intervalSource: 'suggested' };
      }
      if (!s && f.intervalSource === 'suggested') return { ...f, speciesId, intervalSource: 'manual' };
      return { ...f, speciesId };
    });
  };

  const setInterval = (v) => setForm((f) => ({ ...f, wateringIntervalDays: v.replace(/[^\d]/g, ''), intervalSource: 'manual' }));
  const applySuggestion = () => setForm((f) => ({ ...f, wateringIntervalDays: String(suggestion), intervalSource: 'suggested' }));

  const validate = () => {
    const e = {};
    if (!form.name.trim()) e.name = t('validation.required');
    else if (form.name.trim().length > 40) e.name = t('validation.max40');
    const iv = validateInterval(form.wateringIntervalDays);
    if (iv) e.wateringIntervalDays = t(iv);
    const fe = validateInterval(form.fertilizeEveryDays, { required: false });
    if (fe) e.fertilizeEveryDays = t(fe);
    const re = validateInterval(form.repotEveryMonths, { required: false, max: 36 });
    if (re) e.repotEveryMonths = t(re === 'validation.intervalRange' ? 'validation.monthRange' : re);
    if (form.note.length > 500) e.note = t('validation.max500');
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const submit = async (ev) => {
    ev.preventDefault();
    setFormError(null);
    if (!validate()) {
      document.querySelector('[aria-invalid="true"]')?.focus();
      return;
    }
    setBusy(true);
    try {
      const payload = { ...form, photo: photo?.blob || null, removePhoto: removePhoto && !photo };
      const saved = editing ? await api.updatePlant(id, payload) : await api.createPlant(payload);
      notify(t(editing ? 'plants.saved' : 'plants.created', { name: saved.name }));
      navigate(`/plants/${saved.id}`, { replace: editing });
    } catch (err) {
      setErrors(fieldErrors(t, err));
      setFormError(err);
    } finally {
      setBusy(false);
    }
  };

  if (loadState.error?.code === 'not_found') return <NotFound />;

  return (
    <div className="mx-auto max-w-2xl">
      <Link to={editing ? `/plants/${id}` : '/plants'} className="mb-4 inline-flex items-center gap-1 text-sm font-semibold text-stone-600 hover:text-stone-900 dark:text-stone-400 dark:hover:text-white">
        <Icon name="chevronLeft" className="h-4 w-4" /> {editing ? t('common.back') : t('plants.title')}
      </Link>
      <PageHeader title={editing ? t('plants.editTitle') : t('plants.newTitle')} />
      {loadState.error && <ErrorState error={loadState.error} onRetry={load} />}
      {loadState.loading ? (
        <Card className="space-y-4 p-6"><Skeleton className="h-11 w-full" /><Skeleton className="h-11 w-full" /><Skeleton className="h-24 w-full" /></Card>
      ) : !loadState.error && (
        <Card as="form" onSubmit={submit} noValidate className="space-y-6 p-5 sm:p-6">
          {formError && <Notice tone="coral" icon="alert">{errMsg(t, formError)}</Notice>}

          <Field label={t('plants.name')} error={errors.name} hint={t('plants.nameHint')}>
            <input className={inputCls} value={form.name} maxLength={60} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          </Field>

          <Field label={t('plants.species')} hint={t('plants.speciesHint')}>
            <select className={inputCls} value={form.speciesId} onChange={(e) => setSpecies(e.target.value)}>
              <option value={UNKNOWN_SPECIES}>{t('plants.speciesUnknown')}</option>
              {[...SPECIES].sort((a, b) => (lang === 'en' ? a.en.localeCompare(b.en) : a.tr.localeCompare(b.tr, 'tr'))).map((s) => (
                <option key={s.id} value={s.id}>{lang === 'en' ? s.en : s.tr} ({s.latin})</option>
              ))}
            </select>
          </Field>

          <fieldset>
            <legend className="mb-1.5 text-sm font-semibold text-stone-800 dark:text-stone-200">{t('plants.location')}</legend>
            <div className="grid grid-cols-2 gap-3">
              {[['indoor', 'home', 'plants.indoor', 'plants.indoorHint'], ['outdoor', 'sun', 'plants.outdoor', 'plants.outdoorHint']].map(([v, icon, label, hint]) => (
                <label key={v} className={`flex cursor-pointer flex-col gap-1 rounded-2xl border-2 p-3 transition ${form.location === v ? 'border-leaf-600 bg-leaf-50 dark:bg-leaf-950/40' : 'border-stone-200 hover:border-stone-300 dark:border-stone-700'}`}>
                  <span className="flex items-center gap-2 font-semibold">
                    <input type="radio" name="location" value={v} checked={form.location === v} onChange={() => setForm({ ...form, location: v })} />
                    <Icon name={icon} className="h-5 w-5" /> {t(label)}
                  </span>
                  <span className="text-xs text-stone-600 dark:text-stone-400">{t(hint)}</span>
                </label>
              ))}
            </div>
          </fieldset>

          <div>
            <Field label={t('plants.interval')} error={errors.wateringIntervalDays}>
              <input inputMode="numeric" pattern="[0-9]*" className={inputCls} value={form.wateringIntervalDays} onChange={(e) => setInterval(e.target.value)} placeholder={t('plants.intervalPlaceholder')} />
            </Field>
            <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-stone-600 dark:text-stone-400">
              {form.wateringIntervalDays && <IntervalSource source={form.intervalSource} />}
              {suggestion && form.intervalSource === 'manual' && Number(form.wateringIntervalDays) !== suggestion && (
                <>
                  <span>{t('plants.suggestionIs', { n: suggestion })}</span>
                  <button type="button" onClick={applySuggestion} className="tap rounded-lg px-1 font-semibold text-leaf-800 underline underline-offset-2 dark:text-leaf-300">{t('plants.applySuggestion')}</button>
                </>
              )}
              {!suggestion && <span>{t('plants.noSuggestion')}</span>}
              {suggestion && <span className="w-full">{t('plants.suggestionSource')}</span>}
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={t('plants.fertilize')} optional error={errors.fertilizeEveryDays} hint={t('plants.fertilizeHint')}>
              <input inputMode="numeric" pattern="[0-9]*" className={inputCls} value={form.fertilizeEveryDays} onChange={(e) => setForm({ ...form, fertilizeEveryDays: e.target.value.replace(/[^\d]/g, '') })} />
            </Field>
            <Field label={t('plants.repot')} optional error={errors.repotEveryMonths} hint={t('plants.repotHint')}>
              <input inputMode="numeric" pattern="[0-9]*" className={inputCls} value={form.repotEveryMonths} onChange={(e) => setForm({ ...form, repotEveryMonths: e.target.value.replace(/[^\d]/g, '') })} />
            </Field>
          </div>

          <Field label={t('plants.photo')} optional>
            <PhotoPicker
              value={photo}
              onChange={(v) => { setPhoto(v); if (v) setRemovePhoto(false); }}
              existingUrl={removePhoto ? null : existingPhoto}
              onRemoveExisting={() => setRemovePhoto(true)}
            />
          </Field>

          <Field label={t('plants.note')} optional error={errors.note} hint={t('common.charsLeft', { n: 500 - form.note.length })}>
            <textarea rows={3} maxLength={500} className={inputCls} value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} />
          </Field>

          <div className="flex flex-col-reverse gap-2 border-t border-stone-100 pt-5 sm:flex-row sm:justify-end dark:border-stone-800">
            <Button variant="secondary" onClick={() => navigate(-1)}>{t('common.cancel')}</Button>
            <Button type="submit" loading={busy} icon="check">{editing ? t('common.save') : t('plants.add')}</Button>
          </div>
        </Card>
      )}
    </div>
  );
}
