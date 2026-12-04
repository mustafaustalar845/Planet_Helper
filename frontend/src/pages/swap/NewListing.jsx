import { useState } from 'react';
import { api } from '../../api';
import { useI18n } from '../../i18n/I18nProvider';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { useRouter, Link } from '../../router';
import { CITIES } from '../../lib/cities';
import { swapTextProblem } from '../../lib/validators';
import { errMsg, fieldErrors } from '../../lib/errorText';
import { Button, Card, Field, Notice, PageHeader, inputCls } from '../../components/ui';
import PhotoPicker from '../../components/PhotoPicker';
import Icon from '../../components/Icon';
import { PreviewBadge, SafetyNotice } from './swapUi';

export default function NewListing() {
  const { t } = useI18n();
  const { user } = useAuth();
  const notify = useToast();
  const { navigate } = useRouter();
  const [form, setForm] = useState({ title: '', kind: 'seedling', speciesText: '', quantity: '1', cityId: user.cityId || '', description: '' });
  const [photo, setPhoto] = useState(null);
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState(null);
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  const validate = () => {
    const e = {};
    if (form.title.trim().length < 3 || form.title.trim().length > 60) e.title = t('validation.titleLength');
    if (!form.speciesText.trim()) e.speciesText = t('validation.required');
    if (!/^\d+$/.test(form.quantity) || Number(form.quantity) < 1 || Number(form.quantity) > 999) e.quantity = t('validation.quantity');
    if (!form.cityId) e.cityId = t('validation.required');
    if (form.description.length > 500) e.description = t('validation.max500');
    ['title', 'speciesText', 'description'].forEach((k) => {
      const prob = swapTextProblem(form[k]);
      if (prob && !e[k]) e[k] = t(prob);
    });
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
      const l = await api.createListing({ ...form, photo: photo?.blob || null });
      notify(t('swap.created'));
      navigate(`/swap/listings/${l.id}`, { replace: true });
    } catch (err) {
      setErrors(fieldErrors(t, err));
      setFormError(err);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-2xl">
      <Link to="/swap" className="mb-4 inline-flex items-center gap-1 text-sm font-semibold text-stone-600 hover:text-stone-900 dark:text-stone-400 dark:hover:text-white">
        <Icon name="chevronLeft" className="h-4 w-4" /> {t('swap.title')}
      </Link>
      <PageHeader title={t('swap.newListing')} badge={<PreviewBadge />} subtitle={t('swap.newSubtitle')} />
      <SafetyNotice className="mb-5" />
      <Card as="form" onSubmit={submit} noValidate className="space-y-5 p-5 sm:p-6">
        {formError && <Notice tone="coral" icon="alert">{errMsg(t, formError)}</Notice>}
        <Field label={t('swap.fTitle')} error={errors.title}>
          <input className={inputCls} maxLength={60} value={form.title} onChange={set('title')} placeholder={t('swap.fTitlePh')} />
        </Field>
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label={t('swap.fKind')}>
            <select className={inputCls} value={form.kind} onChange={set('kind')}>
              {['seedling', 'seed', 'cutting'].map((k) => <option key={k} value={k}>{t(`swap.kind.${k}`)}</option>)}
            </select>
          </Field>
          <Field label={t('swap.fSpecies')} error={errors.speciesText}>
            <input className={inputCls} maxLength={40} value={form.speciesText} onChange={set('speciesText')} />
          </Field>
          <Field label={t('swap.fQty')} error={errors.quantity}>
            <input inputMode="numeric" pattern="[0-9]*" className={inputCls} value={form.quantity} onChange={(e) => setForm({ ...form, quantity: e.target.value.replace(/[^\d]/g, '') })} />
          </Field>
        </div>
        <Field label={t('swap.fCity')} error={errors.cityId} hint={t('swap.fCityHint')}>
          <select className={inputCls} value={form.cityId} onChange={set('cityId')}>
            <option value="">{t('weather.selectCity')}</option>
            {CITIES.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </Field>
        <Field label={t('swap.fDesc')} optional error={errors.description} hint={t('common.charsLeft', { n: 500 - form.description.length })}>
          <textarea rows={3} maxLength={500} className={inputCls} value={form.description} onChange={set('description')} />
        </Field>
        <Field label={t('plants.photo')} optional>
          <PhotoPicker value={photo} onChange={setPhoto} />
        </Field>
        <p className="flex items-center gap-1.5 text-xs text-stone-600 dark:text-stone-400"><Icon name="info" className="h-4 w-4" />{t('swap.noMoney')}</p>
        <div className="flex flex-col-reverse gap-2 border-t border-stone-100 pt-5 sm:flex-row sm:justify-end dark:border-stone-800">
          <Button variant="secondary" onClick={() => navigate(-1)}>{t('common.cancel')}</Button>
          <Button type="submit" icon="check" loading={busy}>{t('swap.publish')}</Button>
        </div>
      </Card>
    </div>
  );
}
