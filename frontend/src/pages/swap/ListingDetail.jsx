import { useState } from 'react';
import { api } from '../../api';
import { useI18n } from '../../i18n/I18nProvider';
import { useToast } from '../../context/ToastContext';
import { useConfirm } from '../../context/ConfirmContext';
import { useAsync } from '../../lib/useAsync';
import { useDemo } from '../../lib/useDemo';
import { cityById } from '../../lib/cities';
import { formatDateTime } from '../../lib/dates';
import { errMsg } from '../../lib/errorText';
import { Link } from '../../router';
import { Badge, Button, Card, EmptyState, ErrorState, Notice, PrivatePhoto, Skeleton } from '../../components/ui';
import Icon from '../../components/Icon';
import { NotFound } from '../../components/StatusPages';
import { KindBadge, PreviewBadge, RequestBadge, SafetyNotice } from './swapUi';

export default function ListingDetail({ id }) {
  const { t, lang } = useI18n();
  const notify = useToast();
  const confirm = useConfirm();
  const demo = useDemo();
  const { data: l, error, reload } = useAsync(() => api.getListing(id), [id]);
  const [busy, setBusy] = useState(null);

  if (!demo.swapEnabled) return <EmptyState icon="swap" title={t('swap.offTitle')} text={t('swap.offText')} />;
  if (error?.code === 'not_found') return <NotFound />;
  if (error) return <ErrorState error={error} onRetry={reload} />;
  if (!l) return <Skeleton className="h-96 w-full rounded-3xl" />;

  const act = async (key, fn, okMsg) => {
    setBusy(key);
    try {
      await fn();
      notify(okMsg);
      reload();
    } catch (e) {
      notify(errMsg(t, e), 'error');
    } finally {
      setBusy(null);
    }
  };

  const accept = async (r) => {
    const ok = await confirm({ title: t('swap.acceptTitle'), body: t('swap.acceptBody', { name: r.requesterName }), confirmLabel: t('swap.accept') });
    if (ok) act(r.id, () => api.acceptRequest(r.id), t('swap.accepted'));
  };
  const close = async () => {
    const ok = await confirm({ title: t('swap.closeTitle'), body: t('swap.closeBody'), confirmLabel: t('swap.close'), danger: true });
    if (ok) act('close', () => api.closeListing(l.id), t('swap.closed'));
  };
  const withdraw = async (r) => {
    const ok = await confirm({ title: t('swap.withdrawTitle'), body: t('swap.withdrawBody'), confirmLabel: t('swap.withdraw'), danger: true });
    if (ok) act(r.id, () => api.withdrawRequest(r.id), t('swap.withdrawn'));
  };
  const request = () => act('request', () => api.requestSwap(l.id), t('swap.requestSent'));

  const myActive = !l.isOwner ? l.requests.find((r) => r.status === 'pending' || r.status === 'accepted') : null;
  const myLast = !l.isOwner ? [...l.requests].sort((a, b) => b.createdAt - a.createdAt)[0] : null;

  return (
    <div className="space-y-6">
      <Link to="/swap" className="inline-flex items-center gap-1 text-sm font-semibold text-stone-600 hover:text-stone-900 dark:text-stone-400 dark:hover:text-white">
        <Icon name="chevronLeft" className="h-4 w-4" /> {t('swap.title')}
      </Link>
      <div className="grid gap-6 lg:grid-cols-5">
        <div className="lg:col-span-2">
          {l.hasPhoto
            ? <PrivatePhoto load={() => api.getListingPhoto(l.id)} alt={t('swap.photoAlt', { title: l.title })} className="aspect-[4/3] w-full rounded-3xl" deps={[l.id]} />
            : <div className="flex aspect-[4/3] items-center justify-center rounded-3xl bg-gradient-to-br from-leaf-100 to-sun-100 text-leaf-800 dark:from-leaf-950 dark:to-stone-900 dark:text-leaf-300"><Icon name="sprout" className="h-16 w-16" /></div>}
        </div>
        <div className="space-y-4 lg:col-span-3">
          <div className="flex flex-wrap items-center gap-2"><PreviewBadge /><KindBadge kind={l.kind} /><Badge tone={l.status === 'open' ? 'green' : 'gray'}>{t(`swap.listingStatus.${l.status}`)}</Badge></div>
          <h1 className="text-2xl font-bold sm:text-3xl" tabIndex={-1} data-page-title>{l.title}</h1>
          <dl className="grid grid-cols-2 gap-3 text-sm">
            <div><dt className="text-stone-600 dark:text-stone-400">{t('swap.fSpecies')}</dt><dd className="font-semibold">{l.speciesText}</dd></div>
            <div><dt className="text-stone-600 dark:text-stone-400">{t('swap.fQty')}</dt><dd className="font-semibold">{l.quantity}</dd></div>
            <div><dt className="text-stone-600 dark:text-stone-400">{t('swap.fCity')}</dt><dd className="flex items-center gap-1 font-semibold"><Icon name="mapPin" className="h-4 w-4" />{cityById(l.cityId)?.name}</dd></div>
            <div><dt className="text-stone-600 dark:text-stone-400">{t('swap.owner')}</dt><dd className="font-semibold">{l.isOwner ? t('swap.you') : l.ownerName}</dd></div>
          </dl>
          {l.description && <p className="whitespace-pre-line text-stone-700 dark:text-stone-300">{l.description}</p>}
          <p className="text-xs text-stone-600 dark:text-stone-400">{formatDateTime(l.createdAt, lang)} · {t('swap.cityOnly')}</p>
        </div>
      </div>

      <SafetyNotice />

      {l.isOwner ? (
        <Card className="p-5">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg font-bold">{t('swap.requestsTitle')}</h2>
            {l.status === 'open' && <Button variant="secondary" icon="x" loading={busy === 'close'} onClick={close}>{t('swap.close')}</Button>}
          </div>
          {l.requests.length === 0 && <p className="text-sm text-stone-600 dark:text-stone-400">{t('swap.noRequestsYet')}</p>}
          <ul className="divide-y divide-stone-100 dark:divide-stone-800">
            {l.requests.map((r) => (
              <li key={r.id} className="flex flex-col gap-3 py-3 sm:flex-row sm:items-center">
                <div className="flex-1">
                  <div className="font-semibold">{r.requesterName}</div>
                  <div className="text-xs text-stone-600 dark:text-stone-400">{formatDateTime(r.createdAt, lang)}</div>
                </div>
                <RequestBadge status={r.status} />
                {r.status === 'pending' && l.status === 'open' && <Button size="sm" icon="check" loading={busy === r.id} onClick={() => accept(r)}>{t('swap.accept')}</Button>}
              </li>
            ))}
          </ul>
        </Card>
      ) : (
        <Card className="p-5">
          <h2 className="mb-4 text-lg font-bold">{t('swap.yourRequest')}</h2>
          {myActive ? (
            <div className="flex flex-wrap items-center gap-3">
              <RequestBadge status={myActive.status} />
              {myActive.status === 'pending' && <Button size="sm" variant="secondary" loading={busy === myActive.id} onClick={() => withdraw(myActive)}>{t('swap.withdraw')}</Button>}
              {myActive.status === 'accepted' && <Notice tone="green" icon="check" className="w-full">{t('swap.acceptedYou')}</Notice>}
            </div>
          ) : l.status === 'open' ? (
            <div className="space-y-3">
              {myLast && <div className="flex items-center gap-2 text-sm text-stone-600 dark:text-stone-400">{t('swap.lastRequest')} <RequestBadge status={myLast.status} /></div>}
              <p className="text-sm text-stone-700 dark:text-stone-300">{t('swap.requestIntro')}</p>
              <Button icon="send" loading={busy === 'request'} onClick={request}>{t('swap.sendRequest')}</Button>
            </div>
          ) : (
            <div className="space-y-3">
              {myLast && <RequestBadge status={myLast.status} />}
              <Notice tone="gray" icon="lock">{t('errors.listing_closed')}</Notice>
            </div>
          )}
        </Card>
      )}
    </div>
  );
}
