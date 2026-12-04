import { useEffect, useRef, useState } from 'react';
import { useI18n } from '../../i18n/I18nProvider';
import { ACCEPT, prepareImage } from '../../lib/image';
import { uuid } from '../../lib/id';
import { errMsg } from '../../lib/errorText';
import { formatDateTime } from '../../lib/dates';
import { Badge, Button, Notice } from '../../components/ui';
import Icon from '../../components/Icon';

const OUTCOME_STYLE = {
  retake: ['sun', 'camera'],
  unsupported: ['gray', 'info'],
  unavailable: ['gray', 'clock'],
  inconclusive: ['sky', 'question'],
  provisional: ['violet', 'flask'],
};

export function OutcomeBadge({ code }) {
  const { t } = useI18n();
  if (!code) return null;
  const [tone, icon] = OUTCOME_STYLE[code] || ['gray', 'info'];
  return <Badge tone={tone} icon={icon}>{t(`cases.outcomeShort.${code}`)}</Badge>;
}

const REVIEW_STYLE = {
  not_requested: ['gray', 'shield'],
  requested: ['sky', 'clock'],
  reviewed: ['green', 'check'],
  another_photo_requested: ['sun', 'camera'],
};

export function ReviewBadge({ status }) {
  const { t } = useI18n();
  const [tone, icon] = REVIEW_STYLE[status] || REVIEW_STYLE.not_requested;
  return <Badge tone={tone} icon={icon}>{t(`cases.review.${status}`)}</Badge>;
}

/** Automated screening result, kept visually separate from the expert's review. */
export function OutcomeCard({ outcome, lang }) {
  const { t } = useI18n();
  if (!outcome) return null;
  const code = outcome.code;
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <OutcomeBadge code={code} />
        <span className="text-xs text-stone-600 dark:text-stone-400">{formatDateTime(outcome.at, lang)}</span>
      </div>
      <h3 className="text-lg font-bold">{t(`cases.outcome.${code}.title`)}</h3>
      <p className="text-sm leading-relaxed text-stone-700 dark:text-stone-300">{t(`cases.outcome.${code}.text`)}</p>
      {code === 'provisional' && (
        <div className="rounded-2xl border border-violet-200 bg-violet-50 p-4 dark:border-violet-900 dark:bg-violet-950/40">
          <div className="text-xs font-semibold uppercase tracking-wide text-violet-900 dark:text-violet-200">{t('cases.possibleIssue')}</div>
          <div className="mt-1 text-lg font-bold text-violet-950 dark:text-violet-50">{outcome.simulated ? t('cases.simLabel') : outcome.label}</div>
          <dl className="mt-2 grid gap-1 text-sm text-violet-950 dark:text-violet-100">
            <div><dt className="inline font-semibold">{t('cases.modelVersion')}:</dt> <dd className="inline">{outcome.modelVersion}</dd></div>
            <div><dt className="inline font-semibold">{t('cases.status')}:</dt> <dd className="inline">{t('cases.provisionalStatus')}</dd></div>
          </dl>
        </div>
      )}
      {outcome.simulated && (
        <Notice tone="sun" icon="flask" title={t('cases.simulationTitle')}>{t('cases.simulationText')}</Notice>
      )}
      {(code === 'provisional' || code === 'inconclusive') && (
        <p className="text-xs font-semibold text-stone-700 dark:text-stone-300">{t('cases.notDiagnosis')}</p>
      )}
    </div>
  );
}

export function ReviewTimeline({ history, lang }) {
  const { t } = useI18n();
  if (!history?.length) return <p className="text-sm text-stone-600 dark:text-stone-400">{t('cases.noReviewYet')}</p>;
  return (
    <ol className="space-y-3">
      {history.map((h, i) => (
        <li key={`${h.type}-${h.at}-${i}`} className={`rounded-2xl border p-4 ${h.type === 'response' ? 'border-leaf-200 bg-leaf-50 dark:border-leaf-900 dark:bg-leaf-950/40' : h.type === 'another_photo' ? 'border-sun-300 bg-sun-50 dark:border-amber-900 dark:bg-amber-950/30' : 'border-stone-200 bg-stone-50 dark:border-stone-700 dark:bg-stone-800/50'}`}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="flex items-center gap-2 text-sm font-bold">
              <Icon name={h.type === 'response' ? 'shield' : h.type === 'another_photo' ? 'camera' : h.type === 'photo_replaced' ? 'upload' : 'send'} className="h-4 w-4" />
              {t(`cases.history.${h.type}`)}
            </span>
            <time className="text-xs text-stone-600 dark:text-stone-400">{formatDateTime(h.at, lang)}</time>
          </div>
          {h.by && <p className="mt-1 text-xs font-semibold text-stone-700 dark:text-stone-300">{t('cases.by', { name: h.by })}</p>}
          {h.note && <p className="mt-2 text-sm"><span className="font-semibold">{t('cases.yourNote')}:</span> {h.note}</p>}
          {h.text && <p className="mt-2 whitespace-pre-line text-sm leading-relaxed">{h.text}</p>}
        </li>
      ))}
    </ol>
  );
}

/**
 * Photo intake: notice -> choose -> preview -> upload with progress.
 * One submission key per chosen photo; retries reuse it (one case per submission, FR-07).
 */
export function UploadFlow({ submit, submitLabel, onDone, disabled }) {
  const { t } = useI18n();
  const inputRef = useRef(null);
  const [ack, setAck] = useState(false);
  const [prepared, setPrepared] = useState(null);
  const [preview, setPreview] = useState(null);
  const [checking, setChecking] = useState(false);
  const [fileError, setFileError] = useState(null);
  const [progress, setProgress] = useState(null);
  const [sendError, setSendError] = useState(null);
  const keyRef = useRef(null);

  useEffect(() => {
    if (!prepared) {
      setPreview(null);
      return undefined;
    }
    const url = URL.createObjectURL(prepared.blob);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [prepared]);

  const choose = async (file) => {
    if (!file) return;
    setFileError(null);
    setSendError(null);
    setChecking(true);
    const res = await prepareImage(file);
    setChecking(false);
    if (inputRef.current) inputRef.current.value = '';
    if (!res.ok) {
      // D1: invalid file -> rejected in the browser, no case is created
      setPrepared(null);
      setFileError(t(`photo.error.${res.reason}`));
      return;
    }
    keyRef.current = uuid(); // new photo = new submission
    setPrepared(res);
  };

  const send = async () => {
    setSendError(null);
    setProgress(0);
    try {
      const result = await submit({ file: prepared.blob, submissionKey: keyRef.current, onProgress: setProgress });
      onDone(result);
    } catch (e) {
      setSendError(e);
      if (e.code === 'invalid_file') {
        setPrepared(null);
        keyRef.current = null;
      }
    } finally {
      setProgress(null);
    }
  };

  const uploading = progress !== null;

  return (
    <div className="space-y-4">
      <Notice tone="sky" icon="lock" title={t('cases.noticeTitle')}>
        <ul className="mt-1 list-disc space-y-1 pl-5">
          {['n1', 'n2', 'n3', 'n4', 'n5'].map((k) => <li key={k}>{t(`cases.notice.${k}`)}</li>)}
        </ul>
      </Notice>
      <label className="flex items-start gap-3 rounded-2xl border border-stone-200 bg-white p-3 text-sm font-medium dark:border-stone-700 dark:bg-stone-900">
        <input type="checkbox" className="mt-0.5 shrink-0" checked={ack} onChange={(e) => setAck(e.target.checked)} disabled={uploading} />
        {t('cases.noticeAck')}
      </label>

      <details className="rounded-2xl border border-stone-200 bg-white p-3 text-sm dark:border-stone-700 dark:bg-stone-900">
        <summary className="cursor-pointer font-semibold">{t('cases.tipsTitle')}</summary>
        <ul className="mt-2 list-disc space-y-1 pl-5 text-stone-700 dark:text-stone-300">
          {['t1', 't2', 't3', 't4', 't5'].map((k) => <li key={k}>{t(`cases.tips.${k}`)}</li>)}
        </ul>
      </details>

      <div className="rounded-3xl border-2 border-dashed border-stone-300 p-4 dark:border-stone-600">
        {preview ? (
          <img src={preview} alt={t('photo.previewAlt')} className="mx-auto max-h-72 rounded-2xl object-contain" />
        ) : (
          <div className="flex flex-col items-center py-6 text-center text-sm text-stone-600 dark:text-stone-400">
            <Icon name="image" className="mb-2 h-10 w-10 text-stone-400" />
            {t('cases.noPhotoYet')}
          </div>
        )}
        <input ref={inputRef} type="file" accept={ACCEPT} className="sr-only" tabIndex={-1} aria-hidden="true" onChange={(e) => choose(e.target.files?.[0])} />
        <div className="mt-4 flex flex-wrap justify-center gap-2">
          <Button variant="secondary" icon="image" loading={checking} disabled={!ack || uploading || disabled} onClick={() => inputRef.current?.click()}>
            {prepared ? t('cases.chooseOther') : t('photo.chooseFromGallery')}
          </Button>
        </div>
        <p className="mt-2 text-center text-xs text-stone-600 dark:text-stone-400">{t('photo.rules')}</p>
        {!ack && <p className="mt-1 text-center text-xs font-medium text-stone-700 dark:text-stone-300">{t('cases.ackFirst')}</p>}
        {fileError && <p role="alert" className="mt-2 flex items-center justify-center gap-1 text-sm font-medium text-coral-800 dark:text-coral-300"><Icon name="alert" className="h-4 w-4" />{fileError}</p>}
      </div>

      {uploading && (
        <div>
          <div className="mb-1 flex justify-between text-xs font-semibold"><span>{t('cases.uploading')}</span><span>{Math.round(progress * 100)}%</span></div>
          <div className="h-2.5 overflow-hidden rounded-full bg-stone-200 dark:bg-stone-700" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progress * 100)} aria-label={t('cases.uploading')}>
            <div className="h-full rounded-full bg-leaf-600 transition-all" style={{ width: `${Math.round(progress * 100)}%` }} />
          </div>
        </div>
      )}
      {sendError && (
        <Notice tone="coral" icon="alert" action={sendError.code !== 'invalid_file' && prepared ? <Button size="sm" variant="secondary" icon="refresh" onClick={send}>{t('common.retry')}</Button> : null}>
          {errMsg(t, sendError)} {sendError.code === 'network' && t('cases.retrySafe')}
        </Notice>
      )}
      <Button size="lg" className="w-full" icon="upload" disabled={!prepared || !ack || disabled} loading={uploading} onClick={send}>
        {submitLabel}
      </Button>
    </div>
  );
}
