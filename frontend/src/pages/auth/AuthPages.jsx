import { useEffect, useState } from 'react';
import { Link, useRouter } from '../../router';
import { useI18n } from '../../i18n/I18nProvider';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { api, USE_MOCK } from '../../api';
import { Button, Field, Modal, Notice, PasswordInput, inputCls } from '../../components/ui';
import Icon from '../../components/Icon';
import Brand from '../../components/Brand';
import OfflineBanner from '../../components/OfflineBanner';
import { LangToggle, ThemeToggle } from '../../components/Toolbar';
import { DemoButton } from '../../components/DemoPanel';
import { isEmail } from '../../lib/validators';
import { passwordStrength, PASSWORD_MAX, PASSWORD_MIN } from '../../lib/password';
import { errMsg, fieldErrors } from '../../lib/errorText';

function AuthShell({ title, subtitle, children, wide = false }) {
  const { t } = useI18n();
  const features = [
    ['droplet', 'auth.feature1'], ['snow', 'auth.feature2'], ['camera', 'auth.feature3'], ['swap', 'auth.feature4'],
  ];
  return (
    <div className="flex min-h-dvh flex-col">
      <OfflineBanner />
      <div className="grid flex-1 lg:grid-cols-[1.05fr_1fr]">
        <aside className="relative hidden overflow-hidden bg-gradient-to-br from-leaf-700 via-leaf-800 to-leaf-950 p-12 text-white lg:flex lg:flex-col lg:justify-between">
          <div aria-hidden="true" className="absolute -right-24 -top-24 h-80 w-80 rounded-full bg-leaf-500/30 blur-3xl" />
          <div aria-hidden="true" className="absolute -bottom-32 left-10 h-80 w-80 rounded-full bg-sun-400/20 blur-3xl" />
          <div className="relative"><Brand large inverted to="/login" /></div>
          <div className="relative">
            <p className="max-w-md text-3xl font-bold leading-tight">{t('auth.heroTitle')}</p>
            <ul className="mt-8 space-y-4">
              {features.map(([icon, key]) => (
                <li key={key} className="flex items-center gap-3 text-leaf-50">
                  <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-white/15"><Icon name={icon} /></span>
                  {t(key)}
                </li>
              ))}
            </ul>
          </div>
          <p className="relative text-xs text-leaf-100">{t('auth.footer')}</p>
        </aside>
        <main id="main" className="flex flex-col px-5 py-6 sm:px-10">
          <div className="flex items-center justify-between gap-2">
            <div className="lg:invisible"><Brand to="/login" /></div>
            <div className="flex items-center gap-1">
              <DemoButton className="px-2" />
              <LangToggle className="px-2" />
              <ThemeToggle />
            </div>
          </div>
          <div className={`mx-auto flex w-full flex-1 flex-col justify-center py-8 ${wide ? 'max-w-lg' : 'max-w-md'}`}>
            <h1 className="text-3xl font-bold tracking-tight" tabIndex={-1} data-page-title>{title}</h1>
            {subtitle && <p className="mt-2 text-stone-600 dark:text-stone-400">{subtitle}</p>}
            <div className="mt-8 animate-rise">{children}</div>
          </div>
        </main>
      </div>
    </div>
  );
}

export function PasswordMeter({ value }) {
  const { t } = useI18n();
  const s = passwordStrength(value);
  const len = s.len;
  const labels = [t('auth.strength0'), t('auth.strength1'), t('auth.strength2'), t('auth.strength3')];
  const colors = ['bg-stone-300 dark:bg-stone-600', 'bg-coral-500', 'bg-sun-400', 'bg-leaf-600'];
  return (
    <div className="mt-2" aria-live="polite">
      <div className="flex gap-1.5" aria-hidden="true">
        {[1, 2, 3].map((i) => (
          <span key={i} className={`h-1.5 flex-1 rounded-full transition ${value && s.level >= i ? colors[s.level] : 'bg-stone-200 dark:bg-stone-700'}`} />
        ))}
      </div>
      <p className="mt-1.5 flex justify-between text-xs text-stone-600 dark:text-stone-400">
        <span>{t('auth.strengthLabel')}: <strong className="text-stone-800 dark:text-stone-200">{value ? labels[s.level] : '—'}</strong></span>
        <span>{t('auth.charCount', { n: len, min: PASSWORD_MIN })}</span>
      </p>
    </div>
  );
}

// ---------------- Login ----------------
export function Login() {
  const { t } = useI18n();
  const { login } = useAuth();
  const { navigate, query } = useRouter();
  const [form, setForm] = useState({ email: '', password: '' });
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState(null);
  const [busy, setBusy] = useState(false);
  const [lockedUntil, setLockedUntil] = useState(0);
  const [now, setNow] = useState(Date.now());
  const expired = query.get('expired') === '1';
  const secondsLeft = Math.max(0, Math.ceil((lockedUntil - now) / 1000));

  useEffect(() => {
    if (!lockedUntil) return undefined;
    const id = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(id);
  }, [lockedUntil]);

  const submit = async (e) => {
    e.preventDefault();
    setFormError(null);
    const errs = {};
    if (!isEmail(form.email)) errs.email = t('validation.email');
    if (!form.password) errs.password = t('validation.required');
    setErrors(errs);
    if (Object.keys(errs).length) return;
    setBusy(true);
    try {
      const u = await login(form);
      const next = query.get('next');
      navigate(next && next.startsWith('/') && !next.startsWith('//') ? next : u.role === 'expert' ? '/expert' : '/', { replace: true });
    } catch (err) {
      if (err.code === 'too_many_attempts') {
        setLockedUntil(Date.now() + (err.retryAfter || 30) * 1000);
        setNow(Date.now());
      }
      setFormError(err);
    } finally {
      setBusy(false);
    }
  };

  const fill = (email) => {
    setForm({ email, password: 'leafguard-demo-2026' });
    setErrors({});
  };

  return (
    <AuthShell title={t('auth.loginTitle')} subtitle={t('auth.loginSubtitle')}>
      {expired && <Notice tone="sun" icon="clock" className="mb-5">{t('auth.sessionExpired')}</Notice>}
      <form onSubmit={submit} noValidate className="space-y-5">
        {formError && (
          <Notice tone="coral" icon="alert">
            {formError.code === 'too_many_attempts' && secondsLeft > 0 ? t('errors.too_many_attempts_wait', { s: secondsLeft }) : errMsg(t, formError)}
          </Notice>
        )}
        <Field label={t('auth.email')} error={errors.email}>
          <input type="email" inputMode="email" autoComplete="username" className={inputCls} value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
        </Field>
        <Field label={t('auth.password')} error={errors.password}>
          <PasswordInput value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} autoComplete="current-password" />
        </Field>
        <div className="flex justify-end">
          <Link to="/forgot-password" className="text-sm font-semibold text-leaf-800 underline-offset-4 hover:underline dark:text-leaf-300">{t('auth.forgot')}</Link>
        </div>
        <Button type="submit" size="lg" className="w-full" loading={busy} disabled={secondsLeft > 0}>
          {secondsLeft > 0 ? t('auth.waitSeconds', { s: secondsLeft }) : t('auth.login')}
        </Button>
      </form>
      <p className="mt-6 text-center text-sm text-stone-600 dark:text-stone-400">
        {t('auth.noAccount')} <Link to="/register" className="font-semibold text-leaf-800 underline-offset-4 hover:underline dark:text-leaf-300">{t('auth.createAccount')}</Link>
      </p>
      {USE_MOCK && api.demo && (
        <div className="mt-8 rounded-3xl border border-dashed border-sun-400 bg-sun-50 p-4 dark:border-amber-800 dark:bg-amber-950/30">
          <div className="flex items-center gap-2 text-sm font-bold text-amber-950 dark:text-amber-100"><Icon name="flask" className="h-4 w-4" /> {t('demo.accounts')}</div>
          <p className="mt-1 text-xs text-amber-950/80 dark:text-amber-100/80">{t('demo.accountsHint')}</p>
          <div className="mt-3 grid gap-2 sm:grid-cols-3">
            {api.demo.accounts.map((a) => (
              <Button key={a.email} size="sm" variant="secondary" onClick={() => fill(a.email)}>{t(a.labelKey)}</Button>
            ))}
          </div>
        </div>
      )}
    </AuthShell>
  );
}

// ---------------- Register ----------------
export function Register() {
  const { t } = useI18n();
  const { register } = useAuth();
  const { navigate } = useRouter();
  const [form, setForm] = useState({ email: '', password: '', confirm: '', kvkk: false });
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState(null);
  const [busy, setBusy] = useState(false);
  const [privacyOpen, setPrivacyOpen] = useState(false);

  const validate = () => {
    const e = {};
    if (!isEmail(form.email)) e.email = t('validation.email');
    const s = passwordStrength(form.password);
    if (!form.password) e.password = t('validation.required');
    else if (s.tooLong) e.password = t('validation.passwordMax', { max: PASSWORD_MAX });
    else if (!s.ok) e.password = t('validation.passwordMin', { min: PASSWORD_MIN });
    if (!form.confirm) e.confirm = t('validation.required');
    else if (form.confirm !== form.password) e.confirm = t('validation.passwordMatch');
    if (!form.kvkk) e.kvkk = t('validation.kvkk');
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const submit = async (e) => {
    e.preventDefault();
    setFormError(null);
    if (!validate()) return;
    setBusy(true);
    try {
      await register({ email: form.email, password: form.password, kvkkAck: true });
      navigate('/', { replace: true });
    } catch (err) {
      setErrors(fieldErrors(t, err));
      setFormError(err);
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthShell title={t('auth.registerTitle')} subtitle={t('auth.registerSubtitle')}>
      <form onSubmit={submit} noValidate className="space-y-5">
        {formError && <Notice tone="coral" icon="alert">{errMsg(t, formError)}</Notice>}
        <Field label={t('auth.email')} error={errors.email}>
          <input type="email" inputMode="email" autoComplete="email" className={inputCls} value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
        </Field>
        <div>
          <Field label={t('auth.password')} error={errors.password} hint={t('auth.passwordRule', { min: PASSWORD_MIN })}>
            <PasswordInput value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} autoComplete="new-password" maxLength={PASSWORD_MAX + 20} />
          </Field>
          <PasswordMeter value={form.password} />
        </div>
        <Field label={t('auth.passwordConfirm')} error={errors.confirm}>
          <PasswordInput value={form.confirm} onChange={(e) => setForm({ ...form, confirm: e.target.value })} autoComplete="new-password" />
        </Field>
        <div>
          <label className="flex items-start gap-3 rounded-2xl border border-stone-200 bg-white p-3 text-sm dark:border-stone-700 dark:bg-stone-900">
            <input type="checkbox" className="mt-0.5 shrink-0" checked={form.kvkk} onChange={(e) => setForm({ ...form, kvkk: e.target.checked })} aria-describedby="kvkk-err" />
            <span>
              {t('auth.kvkkAck')}{' '}
              <button type="button" className="font-semibold text-leaf-800 underline underline-offset-4 dark:text-leaf-300" onClick={() => setPrivacyOpen(true)}>{t('auth.kvkkRead')}</button>
            </span>
          </label>
          {errors.kvkk && <p id="kvkk-err" className="mt-1.5 flex items-center gap-1 text-xs font-medium text-coral-800 dark:text-coral-300"><Icon name="alert" className="h-3.5 w-3.5" />{errors.kvkk}</p>}
        </div>
        <Button type="submit" size="lg" className="w-full" loading={busy}>{t('auth.createAccount')}</Button>
        <p className="text-xs text-stone-600 dark:text-stone-400">{t('auth.expertNote')}</p>
      </form>
      <p className="mt-6 text-center text-sm text-stone-600 dark:text-stone-400">
        {t('auth.haveAccount')} <Link to="/login" className="font-semibold text-leaf-800 underline-offset-4 hover:underline dark:text-leaf-300">{t('auth.login')}</Link>
      </p>
      <Modal open={privacyOpen} onClose={() => setPrivacyOpen(false)} title={t('privacy.title')} size="lg">
        <PrivacyText />
      </Modal>
    </AuthShell>
  );
}

// ---------------- Forgot / reset password ----------------
export function ForgotPassword() {
  const { t } = useI18n();
  const [email, setEmail] = useState('');
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(null);

  const submit = async (e) => {
    e.preventDefault();
    if (!isEmail(email)) {
      setError(t('validation.email'));
      return;
    }
    setError(null);
    setBusy(true);
    try {
      setDone(await api.requestPasswordReset({ email }));
    } catch (err) {
      setError(errMsg(t, err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthShell title={t('auth.forgotTitle')} subtitle={t('auth.forgotSubtitle')}>
      {done ? (
        <div className="space-y-4">
          <Notice tone="green" icon="check" title={t('auth.forgotSentTitle')}>{t('auth.forgotSent')}</Notice>
          {USE_MOCK && (
            <Notice tone="sun" icon="flask" title={t('common.simulation')}>
              {t('auth.forgotDemo')}
              {done.demoToken && (
                <div className="mt-2"><Link className="font-semibold underline" to={`/reset-password?token=${done.demoToken}`}>{t('auth.openDemoLink')}</Link></div>
              )}
            </Notice>
          )}
          <Link to="/login" className="inline-flex items-center gap-1 font-semibold text-leaf-800 dark:text-leaf-300"><Icon name="chevronLeft" className="h-4 w-4" /> {t('auth.backToLogin')}</Link>
        </div>
      ) : (
        <form onSubmit={submit} noValidate className="space-y-5">
          <Field label={t('auth.email')} error={error}>
            <input type="email" autoComplete="email" className={inputCls} value={email} onChange={(e) => setEmail(e.target.value)} />
          </Field>
          <Button type="submit" size="lg" className="w-full" loading={busy}>{t('auth.sendReset')}</Button>
          <Link to="/login" className="inline-flex items-center gap-1 text-sm font-semibold text-leaf-800 dark:text-leaf-300"><Icon name="chevronLeft" className="h-4 w-4" /> {t('auth.backToLogin')}</Link>
        </form>
      )}
    </AuthShell>
  );
}

export function ResetPassword() {
  const { t } = useI18n();
  const { query, navigate } = useRouter();
  const notify = useToast();
  const { clearLocal } = useAuth();
  const token = query.get('token') || '';
  const [form, setForm] = useState({ password: '', confirm: '' });
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    const errs = {};
    if (!passwordStrength(form.password).ok) errs.password = t('validation.passwordMin', { min: PASSWORD_MIN });
    if (form.confirm !== form.password) errs.confirm = t('validation.passwordMatch');
    setErrors(errs);
    if (Object.keys(errs).length) return;
    setBusy(true);
    try {
      await api.resetPassword({ token, password: form.password });
      clearLocal();
      notify(t('auth.resetDone'));
      navigate('/login', { replace: true });
    } catch (err) {
      setFormError(err);
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthShell title={t('auth.resetTitle')}>
      <form onSubmit={submit} noValidate className="space-y-5">
        {(!token || formError) && <Notice tone="coral" icon="alert">{formError ? errMsg(t, formError) : t('errors.reset_invalid')}</Notice>}
        <div>
          <Field label={t('auth.newPassword')} error={errors.password} hint={t('auth.passwordRule', { min: PASSWORD_MIN })}>
            <PasswordInput value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} autoComplete="new-password" />
          </Field>
          <PasswordMeter value={form.password} />
        </div>
        <Field label={t('auth.passwordConfirm')} error={errors.confirm}>
          <PasswordInput value={form.confirm} onChange={(e) => setForm({ ...form, confirm: e.target.value })} autoComplete="new-password" />
        </Field>
        <Button type="submit" size="lg" className="w-full" loading={busy} disabled={!token}>{t('auth.setPassword')}</Button>
      </form>
    </AuthShell>
  );
}

// ---------------- KVKK notice ----------------
export function PrivacyText() {
  const { t } = useI18n();
  return (
    <div className="space-y-3 text-sm leading-relaxed text-stone-700 dark:text-stone-300">
      <Notice tone="sun" icon="info">{t('privacy.draft')}</Notice>
      {['p1', 'p2', 'p3', 'p4', 'p5', 'p6'].map((k) => (
        <div key={k}>
          <h3 className="font-semibold text-stone-900 dark:text-white">{t(`privacy.${k}Title`)}</h3>
          <p>{t(`privacy.${k}`)}</p>
        </div>
      ))}
    </div>
  );
}

export function PrivacyPage() {
  const { t } = useI18n();
  return (
    <AuthShell title={t('privacy.title')} wide>
      <PrivacyText />
      <Link to="/login" className="mt-6 inline-flex items-center gap-1 font-semibold text-leaf-800 dark:text-leaf-300"><Icon name="chevronLeft" className="h-4 w-4" /> {t('auth.backToLogin')}</Link>
    </AuthShell>
  );
}
