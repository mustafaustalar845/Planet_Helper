import { useState } from 'react';
import { api } from '../../api';
import { useI18n } from '../../i18n/I18nProvider';
import { useToast } from '../../context/ToastContext';
import { useAsync } from '../../lib/useAsync';
import { formatDateTime } from '../../lib/dates';
import { errMsg, fieldErrors } from '../../lib/errorText';
import { Link, useRouter } from '../../router';
import { Button, Card, ErrorState, Field, Notice, PrivatePhoto, Skeleton, inputCls } from '../../components/ui';
import { LocationBadge, useSpeciesLabel } from '../../components/plant';
import Icon from '../../components/Icon';
import { Forbidden, NotFound } from '../../components/StatusPages';
import { OutcomeCard } from '../cases/caseUi';

export default function ExpertCase({ id }) {
  const { t, lang } = useI18n();
  const notify = useToast();
  const { navigate } = useRouter();
  const speciesLabel = useSpeciesLabel();
  const { data: c, error, reload } = useAsync(() => api.expertCase(id), [id]);
  const [kind, setKind] = useState('response');
  const [text, setText] = useState('');
  const [fieldErr, setFieldErr] = useState(null);
  const [submitError, setSubmitError] = useState(null);
  const [busy, setBusy] = useState(false);

  if (error?.code === 'not_shared' || error?.code === 'forbidden') return <Forbidden />;
  if (error?.code === 'not_found') return <NotFound />;
  if (error) return <ErrorState error={error} onRetry={reload} />;
  if (!c) return <Skeleton className="h-96 w-full rounded-3xl" />;

  const submit = async (e) => {
    e.preventDefault();
    setSubmitError(null);
    const len = text.trim().length;
    if (len < 10 || len > 2000) {
      setFieldErr(t('validation.textLength'));
      return;
    }
    setFieldErr(null);
    setBusy(true);
    try {
      await api.expertRespond(c.id, { kind, text });
      notify(kind === 'response' ? t('expert.sent') : t('expert.photoRequested'));
      navigate('/expert', { replace: true });
    } catch (err) {
      setFieldErr(fieldErrors(t, err).text || null);
      setSubmitError(err);
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <Link to="/expert" className="inline-flex items-center gap-1 text-sm font-semibold text-stone-600 hover:text-stone-900 dark:text-stone-400 dark:hover:text-white">
        <Icon name="chevronLeft" className="h-4 w-4" /> {t('expert.title')}
      </Link>
      <div>
        <h1 className="text-2xl font-bold sm:text-3xl" tabIndex={-1} data-page-title>{t('expert.caseTitle', { species: speciesLabel(c.speciesId) })}</h1>
        <p className="mt-1 text-sm text-stone-600 dark:text-stone-400">{t('expert.owner', { alias: c.ownerAlias })} · {t('expert.requestedAt', { time: formatDateTime(c.requestedAt, lang) })}</p>
        <div className="mt-2"><LocationBadge location={c.location} /></div>
      </div>

      <div className="grid gap-6 lg:grid-cols-5">
        <div className="space-y-4 lg:col-span-2">
          <PrivatePhoto load={() => api.expertCasePhoto(c.id)} alt={t('expert.photoAlt')} className="aspect-square w-full rounded-3xl" deps={[c.id]} />
          {c.note && <Notice tone="gray" icon="message" title={t('expert.ownerNote')}>{c.note}</Notice>}
        </div>
        <div className="space-y-6 lg:col-span-3">
          <Card className="p-5">
            <h2 className="mb-3 flex items-center gap-2 text-sm font-bold uppercase tracking-wide text-stone-600 dark:text-stone-400"><Icon name="flask" className="h-4 w-4" />{t('cases.automatedTitle')}</h2>
            <OutcomeCard outcome={c.outcome} lang={lang} />
          </Card>
          <Card as="form" onSubmit={submit} noValidate className="space-y-4 p-5">
            <h2 className="flex items-center gap-2 text-lg font-bold"><Icon name="shield" className="h-5 w-5" />{t('expert.yourReview')}</h2>
            {submitError && <Notice tone="coral" icon="alert">{errMsg(t, submitError)}</Notice>}
            <fieldset className="grid gap-2 sm:grid-cols-2">
              <legend className="sr-only">{t('expert.kind')}</legend>
              {[['response', 'check', 'expert.kindResponse'], ['another_photo', 'camera', 'expert.kindPhoto']].map(([v, icon, key]) => (
                <label key={v} className={`flex cursor-pointer items-center gap-2 rounded-2xl border-2 p-3 text-sm font-semibold ${kind === v ? 'border-leaf-600 bg-leaf-50 dark:bg-leaf-950/40' : 'border-stone-200 dark:border-stone-700'}`}>
                  <input type="radio" name="kind" value={v} checked={kind === v} onChange={() => setKind(v)} />
                  <Icon name={icon} className="h-5 w-5" /> {t(key)}
                </label>
              ))}
            </fieldset>
            <Field label={kind === 'response' ? t('expert.responseLabel') : t('expert.photoReasonLabel')} error={fieldErr} hint={t('expert.textHint', { n: text.trim().length })}>
              <textarea rows={6} maxLength={2000} className={inputCls} value={text} onChange={(e) => setText(e.target.value)} />
            </Field>
            <p className="text-xs text-stone-600 dark:text-stone-400">{t('expert.onceNote')}</p>
            <div className="flex justify-end">
              <Button type="submit" icon="send" loading={busy}>{kind === 'response' ? t('expert.sendResponse') : t('expert.sendPhotoRequest')}</Button>
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}
