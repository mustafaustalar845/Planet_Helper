import { useState } from 'react';
import { api } from '../../api';
import { useI18n } from '../../i18n/I18nProvider';
import { useToast } from '../../context/ToastContext';
import { useConfirm } from '../../context/ConfirmContext';
import { useAsync } from '../../lib/useAsync';
import { useDemo } from '../../lib/useDemo';
import { canRequestReview } from '../../lib/screening';
import { formatDateTime } from '../../lib/dates';
import { errMsg } from '../../lib/errorText';
import { Link, useRouter } from '../../router';
import { Badge, Button, Card, ErrorState, Field, Modal, Notice, PrivatePhoto, Skeleton, inputCls } from '../../components/ui';
import { LocationBadge, useSpeciesLabel } from '../../components/plant';
import Icon from '../../components/Icon';
import { NotFound } from '../../components/StatusPages';
import { OutcomeCard, ReviewBadge, ReviewTimeline, UploadFlow } from './caseUi';

function ShareDialog({ open, onClose, caseData, onShared }) {
  const { t } = useI18n();
  const notify = useToast();
  const [consent, setConsent] = useState(false);
  const [note, setNote] = useState('');
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  const send = async () => {
    if (!consent) {
      setError({ code: 'consent' });
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const c = await api.requestReview(caseData.id, { consent: true, note });
      notify(c.duplicate ? t('cases.alreadyRequested') : t('cases.requested'));
      onShared(c);
      onClose();
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal open={open} onClose={onClose} title={t('cases.shareTitle')}
      footer={(
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="secondary" onClick={onClose}>{t('common.cancel')}</Button>
          <Button icon="send" loading={busy} onClick={send}>{t('cases.shareConfirm')}</Button>
        </div>
      )}
    >
      <div className="space-y-4 text-sm">
        <p>{t('cases.shareIntro')}</p>
        <ul className="list-disc space-y-1 pl-5 text-stone-700 dark:text-stone-300">
          {['s1', 's2', 's3'].map((k) => <li key={k}>{t(`cases.shareWhat.${k}`)}</li>)}
        </ul>
        <Notice tone="gray" icon="lock">{t('cases.shareNot')}</Notice>
        <Field label={t('cases.shareNote')} optional hint={t('common.charsLeft', { n: 500 - note.length })}>
          <textarea rows={3} maxLength={500} className={inputCls} value={note} onChange={(e) => setNote(e.target.value)} />
        </Field>
        <label className="flex items-start gap-3 rounded-2xl border border-stone-200 p-3 font-medium dark:border-stone-700">
          <input type="checkbox" className="mt-0.5 shrink-0" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
          {t('cases.consent')}
        </label>
        {error && (
          <p role="alert" className="flex items-center gap-1 font-medium text-coral-800 dark:text-coral-300">
            <Icon name="alert" className="h-4 w-4" /> {error.code === 'consent' ? t('validation.consent') : errMsg(t, error)}
          </p>
        )}
      </div>
    </Modal>
  );
}

export default function CaseDetail({ id }) {
  const { t, lang } = useI18n();
  const notify = useToast();
  const confirm = useConfirm();
  const { navigate } = useRouter();
  const demo = useDemo();
  const speciesLabel = useSpeciesLabel();
  const { data: c, error, reload, setData } = useAsync(() => api.getCase(id), [id]);
  const [shareOpen, setShareOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  if (error?.code === 'not_found') return <NotFound />;
  if (error) return <ErrorState error={error} onRetry={reload} />;
  if (!c) return <div className="space-y-4"><Skeleton className="h-10 w-64" /><Skeleton className="h-72 w-full rounded-3xl" /></div>;

  const remove = async () => {
    const ok = await confirm({ title: t('cases.deleteTitle'), body: t('cases.deleteBody'), confirmLabel: t('common.delete'), danger: true });
    if (!ok) return;
    setDeleting(true);
    try {
      await api.deleteCase(c.id);
      notify(t('cases.deleted'));
      navigate('/cases', { replace: true });
    } catch (e) {
      notify(errMsg(t, e), 'error');
      setDeleting(false);
    }
  };

  const needsPhoto = c.outcome?.code === 'retake' || c.review.status === 'another_photo_requested';
  const replace = ({ file, submissionKey, onProgress }) => api.replaceCasePhoto(c.id, { file, submissionKey, onProgress });

  return (
    <div className="space-y-6">
      <Link to="/cases" className="inline-flex items-center gap-1 text-sm font-semibold text-stone-600 hover:text-stone-900 dark:text-stone-400 dark:hover:text-white">
        <Icon name="chevronLeft" className="h-4 w-4" /> {t('cases.title')}
      </Link>
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold sm:text-3xl" tabIndex={-1} data-page-title>{t('cases.detailTitle', { name: c.plantName })}</h1>
          <p className="mt-1 text-sm text-stone-600 dark:text-stone-400">{speciesLabel(c.speciesId)} · {formatDateTime(c.createdAt, lang)}</p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            <LocationBadge location={c.location} />
            {c.plantArchived && <Badge tone="gray" icon="archive">{t('plants.archived')}</Badge>}
          </div>
        </div>
        <Button variant="danger" icon="trash" loading={deleting} onClick={remove}>{t('cases.delete')}</Button>
      </div>

      <div className="grid gap-6 lg:grid-cols-5">
        <div className="lg:col-span-2">
          <PrivatePhoto load={() => api.getCasePhoto(c.id)} alt={t('cases.photoAlt', { name: c.plantName })} className="aspect-square w-full rounded-3xl" deps={[c.id, c.lastPhotoAt]} />
          <p className="mt-2 flex items-center gap-1.5 text-xs text-stone-600 dark:text-stone-400"><Icon name="lock" className="h-3.5 w-3.5" />{t('cases.privatePhoto')}</p>
        </div>
        <div className="space-y-6 lg:col-span-3">
          <Card className="p-5">
            <h2 className="mb-3 flex items-center gap-2 text-sm font-bold uppercase tracking-wide text-stone-600 dark:text-stone-400"><Icon name="flask" className="h-4 w-4" />{t('cases.automatedTitle')}</h2>
            <OutcomeCard outcome={c.outcome} lang={lang} />
          </Card>

          <Card className="p-5">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h2 className="flex items-center gap-2 text-sm font-bold uppercase tracking-wide text-stone-600 dark:text-stone-400"><Icon name="shield" className="h-4 w-4" />{t('cases.expertTitle')}</h2>
              <ReviewBadge status={c.review.status} />
            </div>
            <ReviewTimeline history={c.review.history} lang={lang} />
            <div className="mt-4">
              {!demo.expertEnabled && <Notice tone="gray" icon="clock">{t('errors.expert_unavailable')}</Notice>}
              {demo.expertEnabled && canRequestReview(c) && (
                <Button icon="send" variant="secondary" onClick={() => setShareOpen(true)}>
                  {c.review.status === 'reviewed' ? t('cases.askAgain') : t('cases.askExpert')}
                </Button>
              )}
              {demo.expertEnabled && c.outcome?.code === 'retake' && c.review.status === 'not_requested' && (
                <p className="text-sm text-stone-600 dark:text-stone-400">{t('cases.retakeBeforeExpert')}</p>
              )}
            </div>
          </Card>
        </div>
      </div>

      {needsPhoto && (
        <Card className="p-5 sm:p-6">
          <h2 className="mb-1 text-lg font-bold">{t('cases.replaceTitle')}</h2>
          <p className="mb-4 text-sm text-stone-600 dark:text-stone-400">{c.review.status === 'another_photo_requested' ? t('cases.replaceForExpert') : t('cases.replaceForRetake')}</p>
          {c.plantArchived ? (
            <Notice tone="gray" icon="archive">{t('cases.replaceArchived')}</Notice>
          ) : (
            <UploadFlow submit={replace} submitLabel={t('cases.sendReplacement')} onDone={(res) => { setData(res); notify(t('cases.replaced')); }} />
          )}
        </Card>
      )}

      <ShareDialog open={shareOpen} onClose={() => setShareOpen(false)} caseData={c} onShared={setData} />
    </div>
  );
}
