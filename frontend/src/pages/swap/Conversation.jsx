import { useEffect, useRef, useState } from 'react';
import { api } from '../../api';
import { useI18n } from '../../i18n/I18nProvider';
import { useAsync } from '../../lib/useAsync';
import { useDemo } from '../../lib/useDemo';
import { formatDateTime } from '../../lib/dates';
import { swapTextProblem } from '../../lib/validators';
import { errMsg } from '../../lib/errorText';
import { Link } from '../../router';
import { Button, Card, EmptyState, ErrorState, SkeletonList, inputCls } from '../../components/ui';
import Icon from '../../components/Icon';
import { NotFound } from '../../components/StatusPages';
import { PreviewBadge, ReportBlock, SafetyNotice } from './swapUi';

export default function Conversation({ id }) {
  const { t, lang } = useI18n();
  const demo = useDemo();
  const { data: msgs, error, loading, reload, setData } = useAsync(() => api.listMessages(id), [id]);
  const [text, setText] = useState('');
  const [sendError, setSendError] = useState(null);
  const [busy, setBusy] = useState(false);
  const endRef = useRef(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: 'end' });
  }, [msgs?.length]);

  if (!demo.swapEnabled) return <EmptyState icon="swap" title={t('swap.offTitle')} text={t('swap.offText')} />;
  if (error?.code === 'not_found') return <NotFound />;

  const send = async (e) => {
    e.preventDefault();
    const v = text.trim();
    if (!v) return;
    const prob = swapTextProblem(v);
    if (prob) {
      setSendError(t(prob));
      return;
    }
    setBusy(true);
    setSendError(null);
    try {
      const m = await api.sendMessage(id, { text: v });
      setData((list) => [...(list || []), m]);
      setText('');
    } catch (err) {
      setSendError(err.fields?.text ? t(err.fields.text) : errMsg(t, err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <Link to="/swap" className="inline-flex items-center gap-1 text-sm font-semibold text-stone-600 hover:text-stone-900 dark:text-stone-400 dark:hover:text-white">
        <Icon name="chevronLeft" className="h-4 w-4" /> {t('swap.title')}
      </Link>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-2xl font-bold" tabIndex={-1} data-page-title>{t('swap.chatTitle')}</h1>
          <PreviewBadge />
        </div>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="secondary" icon="refresh" onClick={reload}>{t('common.refresh')}</Button>
          <ReportBlock targetType="conversation" targetId={id} blockTarget={id} />
        </div>
      </div>
      <SafetyNotice />
      <Card className="p-4">
        {loading && !msgs && <SkeletonList rows={3} />}
        {error && <ErrorState error={error} onRetry={reload} compact />}
        {msgs && msgs.length === 0 && <p className="py-6 text-center text-sm text-stone-600 dark:text-stone-400">{t('swap.noMessages')}</p>}
        {msgs && msgs.length > 0 && (
          <ol className="max-h-[50dvh] space-y-3 overflow-y-auto pr-1" aria-live="polite">
            {msgs.map((m) => (
              <li key={m.id} className={`flex ${m.mine ? 'justify-end' : 'justify-start'}`}>
                <div className={`max-w-[85%] rounded-3xl px-4 py-2.5 text-sm ${m.mine ? 'rounded-br-lg bg-leaf-700 text-white' : 'rounded-bl-lg bg-stone-100 text-stone-900 dark:bg-stone-800 dark:text-stone-100'}`}>
                  <div className={`mb-0.5 text-[11px] font-semibold ${m.mine ? 'text-leaf-100' : 'text-stone-600 dark:text-stone-400'}`}>
                    {m.mine ? t('swap.you') : m.senderName} · {formatDateTime(m.at, lang)}
                  </div>
                  <p className="whitespace-pre-line break-words">{m.text}</p>
                </div>
              </li>
            ))}
            <li ref={endRef} aria-hidden="true" />
          </ol>
        )}
        <form onSubmit={send} noValidate className="mt-4 flex flex-col gap-2 border-t border-stone-100 pt-4 sm:flex-row sm:items-end dark:border-stone-800">
          <div className="flex-1">
            <label htmlFor="msg" className="sr-only">{t('swap.messageLabel')}</label>
            <textarea id="msg" rows={2} maxLength={500} className={inputCls} value={text} onChange={(e) => setText(e.target.value)} placeholder={t('swap.messagePh')} aria-describedby={sendError ? 'msg-err' : undefined} aria-invalid={sendError ? true : undefined} />
            {sendError && <p id="msg-err" role="alert" className="mt-1 flex items-center gap-1 text-xs font-medium text-coral-800 dark:text-coral-300"><Icon name="alert" className="h-3.5 w-3.5" />{sendError}</p>}
          </div>
          <Button type="submit" icon="send" loading={busy} disabled={!text.trim()}>{t('swap.send')}</Button>
        </form>
      </Card>
    </div>
  );
}
