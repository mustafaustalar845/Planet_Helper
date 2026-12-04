import { useState } from 'react';
import { api } from '../../api';
import { useI18n } from '../../i18n/I18nProvider';
import { useToast } from '../../context/ToastContext';
import { useConfirm } from '../../context/ConfirmContext';
import { useRouter } from '../../router';
import { errMsg } from '../../lib/errorText';
import { Badge, Button, Field, Modal, Notice, inputCls } from '../../components/ui';

export function SafetyNotice({ className = '' }) {
  const { t } = useI18n();
  return (
    <Notice tone="sun" icon="alert" title={t('swap.safetyTitle')} className={className}>
      {t('swap.safetyText')}
    </Notice>
  );
}

export function PreviewBadge() {
  const { t } = useI18n();
  return <Badge tone="violet" icon="flask" className="whitespace-normal">{t('swap.preview')}</Badge>;
}

export function KindBadge({ kind }) {
  const { t } = useI18n();
  const map = { seedling: ['green', 'sprout'], seed: ['sun', 'leaf'], cutting: ['sky', 'leaf'] };
  const [tone, icon] = map[kind] || map.seedling;
  return <Badge tone={tone} icon={icon}>{t(`swap.kind.${kind}`)}</Badge>;
}

export const REQUEST_TONE = { pending: 'sky', accepted: 'green', declined: 'gray', withdrawn: 'gray' };

export function RequestBadge({ status }) {
  const { t } = useI18n();
  return <Badge tone={REQUEST_TONE[status] || 'gray'}>{t(`swap.requestStatus.${status}`)}</Badge>;
}

/** Report + block actions. Blocking asks for confirmation. */
export function ReportBlock({ targetType, targetId, blockTarget, afterBlock }) {
  const { t } = useI18n();
  const notify = useToast();
  const confirm = useConfirm();
  const { navigate } = useRouter();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState('spam');
  const [busy, setBusy] = useState(false);

  const report = async () => {
    setBusy(true);
    try {
      await api.report({ targetType, targetId, reason });
      notify(t('swap.reported'));
      setOpen(false);
    } catch (e) {
      notify(errMsg(t, e), 'error');
    } finally {
      setBusy(false);
    }
  };

  const block = async () => {
    const ok = await confirm({ title: t('swap.blockTitle'), body: t('swap.blockBody'), confirmLabel: t('swap.block'), danger: true });
    if (!ok) return;
    try {
      await api.block(blockTarget);
      notify(t('swap.blocked'));
      if (afterBlock) afterBlock();
      else navigate('/swap', { replace: true });
    } catch (e) {
      notify(errMsg(t, e), 'error');
    }
  };

  return (
    <div className="flex flex-wrap gap-2">
      <Button size="sm" variant="ghost" icon="flag" onClick={() => setOpen(true)}>{t('swap.report')}</Button>
      <Button size="sm" variant="ghost" icon="ban" onClick={block}>{t('swap.block')}</Button>
      <Modal open={open} onClose={() => setOpen(false)} title={t('swap.reportTitle')} size="sm">
        <Field label={t('swap.reportReason')}>
          <select className={inputCls} value={reason} onChange={(e) => setReason(e.target.value)}>
            {['spam', 'commercial', 'personal', 'abuse', 'other'].map((r) => <option key={r} value={r}>{t(`swap.reasons.${r}`)}</option>)}
          </select>
        </Field>
        <p className="mt-3 text-xs text-stone-600 dark:text-stone-400">{t('swap.reportSim')}</p>
        <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="secondary" onClick={() => setOpen(false)}>{t('common.cancel')}</Button>
          <Button icon="flag" loading={busy} onClick={report}>{t('swap.sendReport')}</Button>
        </div>
      </Modal>
    </div>
  );
}
