import { useState } from 'react';
import { api } from '../api';
import { useI18n } from '../i18n/I18nProvider';
import { useTheme } from '../context/ThemeContext';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { useConfirm } from '../context/ConfirmContext';
import { useAsync } from '../lib/useAsync';
import { useDemo } from '../lib/useDemo';
import { passwordStrength, PASSWORD_MIN } from '../lib/password';
import { errMsg, fieldErrors } from '../lib/errorText';
import { Link, useRouter } from '../router';
import { Button, Card, ErrorState, Field, Modal, Notice, PageHeader, PasswordInput, Segmented, inputCls } from '../components/ui';
import Icon from '../components/Icon';
import { PasswordMeter } from './auth/AuthPages';
import { CityPicker } from './WeatherPage';

function Section({ icon, title, children }) {
  return (
    <Card className="p-5 sm:p-6">
      <h2 className="mb-4 flex items-center gap-2 text-lg font-bold"><Icon name={icon} className="h-5 w-5 text-leaf-700 dark:text-leaf-300" />{title}</h2>
      {children}
    </Card>
  );
}

function ChangePassword() {
  const { t } = useI18n();
  const notify = useToast();
  const [form, setForm] = useState({ current: '', next: '', confirm: '' });
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    const errs = {};
    if (!form.current) errs.current = t('validation.required');
    if (!passwordStrength(form.next).ok) errs.next = t('validation.passwordMin', { min: PASSWORD_MIN });
    if (form.confirm !== form.next) errs.confirm = t('validation.passwordMatch');
    setErrors(errs);
    if (Object.keys(errs).length) return;
    setBusy(true);
    try {
      await api.changePassword({ current: form.current, next: form.next });
      notify(t('settings.passwordChanged'));
      setForm({ current: '', next: '', confirm: '' });
    } catch (err) {
      const f = fieldErrors(t, err);
      setErrors(Object.keys(f).length ? f : { current: errMsg(t, err) });
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <Field label={t('settings.currentPassword')} error={errors.current}>
        <PasswordInput value={form.current} onChange={(e) => setForm({ ...form, current: e.target.value })} autoComplete="current-password" />
      </Field>
      <div>
        <Field label={t('auth.newPassword')} error={errors.next} hint={t('auth.passwordRule', { min: PASSWORD_MIN })}>
          <PasswordInput value={form.next} onChange={(e) => setForm({ ...form, next: e.target.value })} autoComplete="new-password" />
        </Field>
        <PasswordMeter value={form.next} />
      </div>
      <Field label={t('auth.passwordConfirm')} error={errors.confirm}>
        <PasswordInput value={form.confirm} onChange={(e) => setForm({ ...form, confirm: e.target.value })} autoComplete="new-password" />
      </Field>
      <Button type="submit" icon="lock" loading={busy}>{t('settings.changePassword')}</Button>
    </form>
  );
}

function DeleteAccount() {
  const { t } = useI18n();
  const notify = useToast();
  const { clearLocal } = useAuth();
  const { navigate } = useRouter();
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState('');
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  const run = async () => {
    if (!password) {
      setError(t('validation.required'));
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await api.deleteAccount({ password });
      clearLocal();
      notify(t('settings.accountDeleted'));
      navigate('/login', { replace: true });
    } catch (err) {
      setError(fieldErrors(t, err).password || errMsg(t, err));
      setBusy(false);
    }
  };

  return (
    <>
      <p className="mb-4 text-sm text-stone-700 dark:text-stone-300">{t('settings.deleteText')}</p>
      <Button variant="danger" icon="trash" onClick={() => setOpen(true)}>{t('settings.deleteAccount')}</Button>
      <Modal open={open} onClose={() => setOpen(false)} title={t('settings.deleteTitle')} size="sm">
        <Notice tone="coral" icon="alert" className="mb-4">{t('settings.deleteWarning')}</Notice>
        <Field label={t('settings.confirmWithPassword')} error={error}>
          <PasswordInput value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" />
        </Field>
        <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="secondary" onClick={() => setOpen(false)}>{t('common.cancel')}</Button>
          <Button variant="danger" icon="trash" loading={busy} onClick={run}>{t('settings.deleteForever')}</Button>
        </div>
      </Modal>
    </>
  );
}

function Blocked() {
  const { t } = useI18n();
  const notify = useToast();
  const { data, error, reload, setData } = useAsync(() => api.listBlocked(), []);
  const unblock = async (u) => {
    try {
      await api.unblock(u.userId);
      setData((list) => list.filter((x) => x.userId !== u.userId));
      notify(t('settings.unblocked', { name: u.name }));
    } catch (e) {
      notify(errMsg(t, e), 'error');
    }
  };
  if (error) return <ErrorState error={error} onRetry={reload} compact />;
  if (!data) return null;
  if (data.length === 0) return <p className="text-sm text-stone-600 dark:text-stone-400">{t('settings.noBlocked')}</p>;
  return (
    <ul className="divide-y divide-stone-100 dark:divide-stone-800">
      {data.map((u) => (
        <li key={u.userId} className="flex items-center justify-between gap-2 py-2">
          <span className="font-medium">{u.name}</span>
          <Button size="sm" variant="secondary" onClick={() => unblock(u)}>{t('settings.unblock')}</Button>
        </li>
      ))}
    </ul>
  );
}

function DisplayName() {
  const { t } = useI18n();
  const { user, setUser } = useAuth();
  const notify = useToast();
  const [name, setName] = useState(user.displayName || '');
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const save = async (e) => {
    e.preventDefault();
    if (!name.trim() || name.trim().length > 30) {
      setError(t('validation.displayName'));
      return;
    }
    setBusy(true);
    setError(null);
    try {
      setUser(await api.updateProfile({ displayName: name }));
      notify(t('settings.saved'));
    } catch (err) {
      setError(errMsg(t, err));
    } finally {
      setBusy(false);
    }
  };
  return (
    <form onSubmit={save} noValidate className="flex flex-col gap-2 sm:flex-row sm:items-end">
      <Field label={t('settings.displayName')} error={error} hint={t('settings.displayNameHint')} className="flex-1">
        <input className={inputCls} value={name} maxLength={30} onChange={(e) => setName(e.target.value)} />
      </Field>
      <Button type="submit" variant="secondary" loading={busy} className={error ? 'sm:mb-6' : 'sm:mb-6'}>{t('common.save')}</Button>
    </form>
  );
}

export default function Settings() {
  const { t, lang, setLang } = useI18n();
  const { theme, setTheme } = useTheme();
  const { user, logout } = useAuth();
  const confirm = useConfirm();
  const demo = useDemo();
  const owner = user.role === 'owner';

  const doLogout = async () => {
    const ok = await confirm({ title: t('settings.logoutTitle'), body: t('settings.logoutBody'), confirmLabel: t('auth.logout') });
    if (ok) logout();
  };

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <PageHeader title={t('settings.title')} />

      <Section icon="globe" title={t('settings.appearance')}>
        <div className="space-y-4">
          <div>
            <div className="mb-2 text-sm font-semibold">{t('settings.language')}</div>
            <Segmented label={t('settings.language')} value={lang} onChange={setLang} options={[{ value: 'tr', label: 'Türkçe' }, { value: 'en', label: 'English' }]} />
          </div>
          <div>
            <div className="mb-2 text-sm font-semibold">{t('settings.theme')}</div>
            <Segmented label={t('settings.theme')} value={theme} onChange={setTheme} options={[{ value: 'light', label: t('settings.light'), icon: 'sun' }, { value: 'dark', label: t('settings.dark'), icon: 'moon' }]} />
          </div>
        </div>
      </Section>

      {owner && (
        <Section icon="mapPin" title={t('weather.city')}>
          <CityPicker />
        </Section>
      )}

      <Section icon="user" title={t('settings.account')}>
        <div className="space-y-5">
          <div>
            <div className="text-sm font-semibold">{t('auth.email')}</div>
            <div className="text-stone-700 dark:text-stone-300">{user.email}</div>
            <div className="mt-1 text-xs text-stone-600 dark:text-stone-400">{t('settings.role')}: {t(`roles.${user.role}`)}</div>
          </div>
          <DisplayName />
        </div>
      </Section>

      <Section icon="lock" title={t('settings.changePassword')}>
        <ChangePassword />
      </Section>

      {owner && demo.swapEnabled && (
        <Section icon="ban" title={t('settings.blockedTitle')}>
          <Blocked />
        </Section>
      )}

      <Section icon="shield" title={t('settings.privacy')}>
        <p className="mb-3 text-sm text-stone-700 dark:text-stone-300">{t('settings.privacyText')}</p>
        <Link to="/privacy" className="inline-flex items-center gap-1 font-semibold text-leaf-800 underline underline-offset-4 dark:text-leaf-300">{t('privacy.title')} <Icon name="chevronRight" className="h-4 w-4" /></Link>
      </Section>

      <Section icon="logout" title={t('settings.session')}>
        <Button variant="secondary" icon="logout" onClick={doLogout}>{t('auth.logout')}</Button>
      </Section>

      {owner && (
        <Section icon="trash" title={t('settings.deleteAccount')}>
          <DeleteAccount />
        </Section>
      )}
    </div>
  );
}
