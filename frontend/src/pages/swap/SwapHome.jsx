import { useState } from 'react';
import { api } from '../../api';
import { useI18n } from '../../i18n/I18nProvider';
import { useAuth } from '../../context/AuthContext';
import { useAsync } from '../../lib/useAsync';
import { useDemo } from '../../lib/useDemo';
import { CITIES, cityById } from '../../lib/cities';
import { formatDateTime } from '../../lib/dates';
import { Link } from '../../router';
import { Badge, Card, EmptyState, ErrorState, PageHeader, PrivatePhoto, Segmented, SkeletonCards, SkeletonList, inputCls } from '../../components/ui';
import Icon from '../../components/Icon';
import { KindBadge, PreviewBadge, RequestBadge, SafetyNotice } from './swapUi';

function ListingCard({ l, mine }) {
  const { t, lang } = useI18n();
  return (
    <Card as={Link} to={`/swap/listings/${l.id}`} className="flex h-full flex-col overflow-hidden transition hover:-translate-y-0.5 hover:shadow-lg">
      {l.hasPhoto
        ? <PrivatePhoto load={() => api.getListingPhoto(l.id)} alt={t('swap.photoAlt', { title: l.title })} className="h-40 w-full" deps={[l.id]} />
        : <div className="flex h-40 items-center justify-center bg-gradient-to-br from-leaf-100 to-sun-100 text-leaf-800 dark:from-leaf-950 dark:to-stone-900 dark:text-leaf-300"><Icon name="sprout" className="h-12 w-12" /></div>}
      <div className="flex flex-1 flex-col p-4">
        <h2 className="font-bold">{l.title}</h2>
        <p className="text-sm text-stone-600 dark:text-stone-400">{l.speciesText} · {t('swap.qty', { n: l.quantity })}</p>
        <div className="mt-3 flex flex-wrap gap-1.5">
          <KindBadge kind={l.kind} />
          <Badge tone="gray" icon="mapPin">{cityById(l.cityId)?.name}</Badge>
          {mine && <Badge tone={l.status === 'open' ? 'green' : 'gray'}>{t(`swap.listingStatus.${l.status}`)}</Badge>}
          {mine && l.pendingCount > 0 && <Badge tone="sky" icon="message">{t('swap.pendingCount', { n: l.pendingCount })}</Badge>}
        </div>
        <p className="mt-auto pt-3 text-xs text-stone-600 dark:text-stone-400">{mine ? t('swap.yourListing') : l.ownerName} · {formatDateTime(l.createdAt, lang)}</p>
      </div>
    </Card>
  );
}

function Browse() {
  const { t } = useI18n();
  const { user } = useAuth();
  const [cityId, setCityId] = useState(user.cityId || '');
  const [q, setQ] = useState('');
  const [query, setQuery] = useState('');
  const { data, error, loading, reload } = useAsync(() => api.listListings({ cityId, q: query }), [cityId, query]);

  return (
    <div>
      <form className="mb-5 flex flex-col gap-2 sm:flex-row" onSubmit={(e) => { e.preventDefault(); setQuery(q); }} role="search">
        <label htmlFor="swap-city" className="sr-only">{t('swap.filterCity')}</label>
        <select id="swap-city" className={`${inputCls} sm:max-w-xs`} value={cityId} onChange={(e) => setCityId(e.target.value)}>
          <option value="">{t('swap.allCities')}</option>
          {CITIES.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
        <div className="relative flex-1">
          <label htmlFor="swap-q" className="sr-only">{t('swap.searchSpecies')}</label>
          <Icon name="search" className="pointer-events-none absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-stone-500" />
          <input id="swap-q" type="search" className={`${inputCls} pl-11`} placeholder={t('swap.searchSpecies')} value={q} onChange={(e) => setQ(e.target.value)} onBlur={() => setQuery(q)} />
        </div>
      </form>
      {loading && !data && <SkeletonCards count={3} />}
      {error && <ErrorState error={error} onRetry={reload} />}
      {data && data.length === 0 && <EmptyState icon="swap" title={t('swap.emptyTitle')} text={t('swap.emptyText')} />}
      {data && data.length > 0 && (
        <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {data.map((l) => <li key={l.id}><ListingCard l={l} /></li>)}
        </ul>
      )}
    </div>
  );
}

function Mine() {
  const { t } = useI18n();
  const { data, error, loading, reload } = useAsync(() => api.myListings(), []);
  return (
    <div>
      {loading && !data && <SkeletonCards count={2} />}
      {error && <ErrorState error={error} onRetry={reload} />}
      {data && data.length === 0 && <EmptyState icon="sprout" title={t('swap.noMineTitle')} text={t('swap.noMineText')} action={<Link to="/swap/new" className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-leaf-700 px-4 font-semibold text-white"><Icon name="plus" />{t('swap.newListing')}</Link>} />}
      {data && data.length > 0 && (
        <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {data.map((l) => <li key={l.id}><ListingCard l={l} mine /></li>)}
        </ul>
      )}
    </div>
  );
}

function MyRequests() {
  const { t, lang } = useI18n();
  const { data, error, loading, reload } = useAsync(() => api.myRequests(), []);
  return (
    <div>
      {loading && !data && <SkeletonList rows={3} />}
      {error && <ErrorState error={error} onRetry={reload} />}
      {data && data.length === 0 && <EmptyState icon="message" title={t('swap.noRequestsTitle')} text={t('swap.noRequestsText')} />}
      {data && data.length > 0 && (
        <ul className="space-y-3">
          {data.map((r) => (
            <li key={r.id}>
              <Card as={Link} to={`/swap/requests/${r.id}`} className="flex items-center gap-3 p-4 hover:shadow-lg">
                <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-sky-100 text-sky-900 dark:bg-sky-900/50 dark:text-sky-100"><Icon name="message" /></span>
                <div className="min-w-0 flex-1">
                  <div className="truncate font-semibold">{r.listingTitle}</div>
                  <div className="text-xs text-stone-600 dark:text-stone-400">{r.ownerName} · {cityById(r.cityId)?.name} · {formatDateTime(r.createdAt, lang)}</div>
                </div>
                <RequestBadge status={r.status} />
              </Card>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export default function SwapHome() {
  const { t } = useI18n();
  const demo = useDemo();
  const [tab, setTab] = useState('browse');

  if (!demo.swapEnabled) {
    return (
      <div>
        <PageHeader title={t('swap.title')} badge={<PreviewBadge />} />
        <EmptyState icon="swap" title={t('swap.offTitle')} text={t('swap.offText')} />
      </div>
    );
  }

  return (
    <div>
      <PageHeader
        title={t('swap.title')}
        badge={<PreviewBadge />}
        subtitle={t('swap.subtitle')}
        actions={<Link to="/swap/new" className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-leaf-700 px-4 text-sm font-semibold text-white hover:bg-leaf-800"><Icon name="plus" />{t('swap.newListing')}</Link>}
      />
      <SafetyNotice className="mb-5" />
      <Segmented
        label={t('swap.tabs')}
        className="mb-5"
        value={tab}
        onChange={setTab}
        options={[
          { value: 'browse', label: t('swap.tabBrowse'), icon: 'search' },
          { value: 'mine', label: t('swap.tabMine'), icon: 'sprout' },
          { value: 'requests', label: t('swap.tabRequests'), icon: 'message' },
        ]}
      />
      {tab === 'browse' && <Browse />}
      {tab === 'mine' && <Mine />}
      {tab === 'requests' && <MyRequests />}
    </div>
  );
}
