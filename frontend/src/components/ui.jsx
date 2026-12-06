import { cloneElement, isValidElement, useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import Icon from './Icon';
import { useI18n } from '../i18n/I18nProvider';

// ---------- Button ----------
const VARIANTS = {
  primary: 'bg-leaf-700 text-white hover:bg-leaf-800 shadow-sm shadow-leaf-900/10',
  secondary: 'border border-stone-300 bg-white text-stone-800 hover:bg-stone-50 dark:border-stone-600 dark:bg-stone-800 dark:text-stone-100 dark:hover:bg-stone-700',
  ghost: 'text-stone-700 hover:bg-stone-100 dark:text-stone-200 dark:hover:bg-stone-800',
  danger: 'bg-coral-700 text-white hover:bg-coral-800',
  sun: 'bg-sun-300 text-stone-900 hover:bg-sun-400',
};

export function Button({ variant = 'primary', size = 'md', loading = false, disabled, icon, className = '', children, type = 'button', ...rest }) {
  const sz = size === 'sm' ? 'min-h-9 px-3 text-sm gap-1.5' : size === 'lg' ? 'min-h-12 px-5 text-base gap-2' : 'min-h-11 px-4 text-sm gap-2';
  return (
    <button
      type={type}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={`inline-flex select-none items-center justify-center rounded-xl font-semibold transition duration-150 active:scale-[.98] disabled:cursor-not-allowed disabled:opacity-55 disabled:active:scale-100 ${sz} ${VARIANTS[variant]} ${className}`}
      {...rest}
    >
      {loading ? <Spinner className="h-4 w-4" /> : icon ? <Icon name={icon} className="h-[18px] w-[18px]" /> : null}
      {children}
    </button>
  );
}

export function IconButton({ icon, label, className = '', ...rest }) {
  return (
    <button type="button" aria-label={label} title={label} className={`tap inline-flex h-10 w-10 items-center justify-center rounded-xl text-stone-700 transition hover:bg-stone-100 dark:text-stone-200 dark:hover:bg-stone-800 ${className}`} {...rest}>
      <Icon name={icon} className="h-5 w-5" />
    </button>
  );
}

export function Spinner({ className = 'h-5 w-5' }) {
  return <span className={`inline-block animate-spin rounded-full border-2 border-current border-t-transparent ${className}`} aria-hidden="true" />;
}

// ---------- Layout bits ----------
export function Card({ className = '', children, as: Tag = 'div', ...rest }) {
  return <Tag className={`rounded-3xl border border-stone-200/80 bg-white shadow-soft dark:border-stone-800 dark:bg-stone-900 ${className}`} {...rest}>{children}</Tag>;
}

export function PageHeader({ title, subtitle, actions, badge }) {
  return (
    <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-2xl font-bold tracking-tight text-stone-900 sm:text-3xl dark:text-white" tabIndex={-1} data-page-title>{title}</h1>
          {badge}
        </div>
        {subtitle && <p className="mt-1.5 max-w-2xl text-sm text-stone-600 dark:text-stone-400">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

const TONES = {
  green: 'bg-leaf-100 text-leaf-900 ring-leaf-200 dark:bg-leaf-900/40 dark:text-leaf-100 dark:ring-leaf-800',
  coral: 'bg-coral-100 text-coral-900 ring-coral-200 dark:bg-coral-900/40 dark:text-coral-100 dark:ring-coral-800',
  sun: 'bg-sun-100 text-amber-900 ring-sun-300 dark:bg-amber-900/40 dark:text-amber-100 dark:ring-amber-800',
  sky: 'bg-sky-100 text-sky-900 ring-sky-200 dark:bg-sky-900/40 dark:text-sky-100 dark:ring-sky-800',
  violet: 'bg-violet-100 text-violet-900 ring-violet-200 dark:bg-violet-900/40 dark:text-violet-100 dark:ring-violet-800',
  gray: 'bg-stone-100 text-stone-800 ring-stone-200 dark:bg-stone-800 dark:text-stone-200 dark:ring-stone-700',
};

export function Badge({ tone = 'gray', icon, children, className = '' }) {
  return (
    <span className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset ${TONES[tone]} ${className}`}>
      {icon && <Icon name={icon} className="h-3.5 w-3.5" strokeWidth={2.2} />}
      {children}
    </span>
  );
}

export function Notice({ tone = 'sky', icon = 'info', title, children, className = '', action }) {
  const box = {
    sky: 'border-sky-200 bg-sky-50 text-sky-950 dark:border-sky-900 dark:bg-sky-950/50 dark:text-sky-100',
    sun: 'border-sun-300 bg-sun-50 text-amber-950 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-100',
    coral: 'border-coral-200 bg-coral-50 text-coral-950 dark:border-coral-900 dark:bg-coral-950/40 dark:text-coral-100',
    green: 'border-leaf-200 bg-leaf-50 text-leaf-950 dark:border-leaf-900 dark:bg-leaf-950/40 dark:text-leaf-100',
    gray: 'border-stone-200 bg-stone-50 text-stone-800 dark:border-stone-700 dark:bg-stone-800/60 dark:text-stone-200',
  }[tone];
  return (
    <div className={`flex gap-3 rounded-2xl border p-4 text-sm ${box} ${className}`}>
      <Icon name={icon} className="mt-0.5 h-5 w-5 shrink-0" />
      <div className="min-w-0 flex-1">
        {title && <div className="font-semibold">{title}</div>}
        {children && <div className={title ? 'mt-1 leading-relaxed' : 'leading-relaxed'}>{children}</div>}
        {action && <div className="mt-3">{action}</div>}
      </div>
    </div>
  );
}

// ---------- States ----------
export function Skeleton({ className = '' }) {
  return <div className={`skeleton rounded-xl ${className}`} aria-hidden="true" />;
}

export function SkeletonCards({ count = 3, className = 'grid gap-4 sm:grid-cols-2 xl:grid-cols-3' }) {
  const { t } = useI18n();
  return (
    <div className={className} role="status" aria-label={t('common.loading')}>
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="rounded-3xl border border-stone-200/80 bg-white p-4 dark:border-stone-800 dark:bg-stone-900">
          <div className="flex gap-3">
            <Skeleton className="h-14 w-14 rounded-2xl" />
            <div className="flex-1 space-y-2 pt-1">
              <Skeleton className="h-4 w-2/3" />
              <Skeleton className="h-3 w-1/2" />
              <Skeleton className="h-6 w-24 rounded-full" />
            </div>
          </div>
        </div>
      ))}
      <span className="sr-only">{t('common.loading')}</span>
    </div>
  );
}

export function SkeletonList({ rows = 4 }) {
  const { t } = useI18n();
  return (
    <div className="space-y-3" role="status" aria-label={t('common.loading')}>
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="flex items-center gap-3 rounded-2xl border border-stone-200/80 bg-white p-3 dark:border-stone-800 dark:bg-stone-900">
          <Skeleton className="h-11 w-11 rounded-xl" />
          <div className="flex-1 space-y-2"><Skeleton className="h-3.5 w-1/2" /><Skeleton className="h-3 w-1/3" /></div>
        </div>
      ))}
    </div>
  );
}

export function EmptyState({ icon = 'leaf', title, text, action }) {
  return (
    <Card className="flex flex-col items-center px-6 py-12 text-center">
      <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-leaf-100 text-leaf-800 dark:bg-leaf-900/50 dark:text-leaf-200">
        <Icon name={icon} className="h-7 w-7" />
      </div>
      <h2 className="text-lg font-semibold text-stone-900 dark:text-white">{title}</h2>
      {text && <p className="mt-1 max-w-sm text-sm text-stone-600 dark:text-stone-400">{text}</p>}
      {action && <div className="mt-5">{action}</div>}
    </Card>
  );
}

export function ErrorState({ error, onRetry, compact = false }) {
  const { t } = useI18n();
  const code = error?.code || 'unknown';
  const msg = t(`errors.${code}`) === `errors.${code}` ? t('errors.unknown') : t(`errors.${code}`);
  return (
    <div role="alert" className={`flex flex-col items-start gap-3 rounded-2xl border border-coral-200 bg-coral-50 text-coral-950 sm:flex-row sm:items-center dark:border-coral-900 dark:bg-coral-950/40 dark:text-coral-100 ${compact ? 'p-3 text-sm' : 'p-4'}`}>
      <Icon name={code === 'network' ? 'wifiOff' : 'alert'} className="h-5 w-5 shrink-0" />
      <div className="flex-1 text-sm">{msg}</div>
      {onRetry && <Button variant="secondary" size="sm" icon="refresh" onClick={onRetry}>{t('common.retry')}</Button>}
    </div>
  );
}

// ---------- Forms ----------
export function Field({ label, hint, error, children, optional, className = '' }) {
  const { t } = useI18n();
  const id = useId();
  const hintId = `${id}-hint`;
  const errId = `${id}-err`;
  const described = [hint ? hintId : null, error ? errId : null].filter(Boolean).join(' ') || undefined;
  const child = isValidElement(children)
    ? cloneElement(children, { id: children.props.id || id, 'aria-describedby': described, 'aria-invalid': error ? true : undefined })
    : children;
  return (
    <div className={className}>
      <label htmlFor={children?.props?.id || id} className="mb-1.5 flex items-baseline justify-between gap-2 text-sm font-semibold text-stone-800 dark:text-stone-200">
        <span>{label}</span>
        {optional && <span className="text-xs font-normal text-stone-500 dark:text-stone-400">{t('common.optional')}</span>}
      </label>
      {child}
      {hint && !error && <p id={hintId} className="mt-1.5 text-xs text-stone-600 dark:text-stone-400">{hint}</p>}
      {error && (
        <p id={errId} className="mt-1.5 flex items-center gap-1 text-xs font-medium text-coral-800 dark:text-coral-300">
          <Icon name="alert" className="h-3.5 w-3.5" /> {error}
        </p>
      )}
    </div>
  );
}

export const inputCls = 'block w-full min-h-11 rounded-xl border border-stone-300 bg-white px-3.5 py-2.5 text-[15px] text-stone-900 placeholder:text-stone-500 transition focus:border-leaf-600 focus:outline-none focus:ring-4 focus:ring-leaf-500/20 aria-[invalid=true]:border-coral-600 disabled:bg-stone-100 dark:border-stone-600 dark:bg-stone-800 dark:text-white dark:placeholder:text-stone-400 dark:disabled:bg-stone-900';

export function PasswordInput({ id, value, onChange, autoComplete = 'current-password', ...rest }) {
  const { t } = useI18n();
  const [show, setShow] = useState(false);
  return (
    <div className="relative">
      <input
        id={id}
        type={show ? 'text' : 'password'}
        value={value}
        onChange={onChange}
        autoComplete={autoComplete}
        spellCheck={false}
        autoCapitalize="none"
        className={`${inputCls} pr-12`}
        {...rest}
      />
      <button
        type="button"
        onClick={() => setShow((s) => !s)}
        className="tap absolute inset-y-0 right-1 my-auto flex h-9 w-10 items-center justify-center rounded-lg text-stone-600 hover:bg-stone-100 dark:text-stone-300 dark:hover:bg-stone-700"
        aria-label={show ? t('auth.hidePassword') : t('auth.showPassword')}
        aria-pressed={show}
      >
        <Icon name={show ? 'eyeOff' : 'eye'} className="h-5 w-5" />
      </button>
    </div>
  );
}

export function Segmented({ value, onChange, options, label, className = '' }) {
  return (
    <div role="radiogroup" aria-label={label} className={`inline-flex flex-wrap gap-1 rounded-2xl border border-stone-200 bg-white p-1 dark:border-stone-700 dark:bg-stone-900 ${className}`}>
      {options.map((o) => {
        const active = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => onChange(o.value)}
            className={`flex min-h-9 items-center gap-1.5 rounded-xl px-3 text-sm font-semibold transition ${active ? 'bg-leaf-700 text-white shadow-sm' : 'text-stone-700 hover:bg-stone-100 dark:text-stone-300 dark:hover:bg-stone-800'}`}
          >
            {o.icon && <Icon name={o.icon} className="h-4 w-4" />}
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

export function Toggle({ checked, onChange, label, description }) {
  const id = useId();
  return (
    <div className="flex items-start justify-between gap-4 py-2">
      <div className="min-w-0">
        <label htmlFor={id} className="text-sm font-semibold text-stone-800 dark:text-stone-100">{label}</label>
        {description && <p className="text-xs text-stone-600 dark:text-stone-400">{description}</p>}
      </div>
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition ${checked ? 'bg-leaf-700' : 'bg-stone-300 dark:bg-stone-600'}`}
      >
        <span className={`inline-block h-5 w-5 rounded-full bg-white shadow transition ${checked ? 'translate-x-6' : 'translate-x-1'}`} />
      </button>
    </div>
  );
}

// ---------- Modal (focus trap, Escape, focus return) ----------
const FOCUSABLE = 'a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])';

export function Modal({ open, onClose, title, children, size = 'md', footer }) {
  const { t } = useI18n();
  const ref = useRef(null);
  const titleId = useId();
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  useEffect(() => {
    if (!open) return undefined;
    const previous = document.activeElement;
    document.body.style.overflow = 'hidden';
    const node = ref.current;
    const focusFirst = () => {
      const auto = node?.querySelector('[autofocus],[data-autofocus]');
      const first = auto || node?.querySelectorAll(FOCUSABLE)[1] || node?.querySelector(FOCUSABLE);
      (first || node)?.focus();
    };
    const id = requestAnimationFrame(focusFirst);
    const onKey = (e) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        closeRef.current();
      }
      if (e.key === 'Tab' && node) {
        const items = [...node.querySelectorAll(FOCUSABLE)].filter((el) => el.offsetParent !== null);
        if (!items.length) return;
        const first = items[0];
        const last = items[items.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener('keydown', onKey);
    return () => {
      cancelAnimationFrame(id);
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
      if (previous && previous.focus) previous.focus();
    };
  }, [open]);

  if (!open) return null;
  const width = size === 'sm' ? 'sm:max-w-md' : size === 'lg' ? 'sm:max-w-2xl' : 'sm:max-w-lg';
  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-4">
      <div className="absolute inset-0 animate-fade bg-stone-950/50 backdrop-blur-[2px]" onClick={onClose} aria-hidden="true" />
      <div
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className={`relative max-h-[92dvh] w-full animate-rise overflow-y-auto rounded-t-3xl bg-white shadow-2xl outline-none sm:rounded-3xl dark:bg-stone-900 ${width}`}
      >
        <div className="sticky top-0 z-10 flex items-center justify-between gap-3 border-b border-stone-200 bg-white/95 px-5 py-4 backdrop-blur dark:border-stone-800 dark:bg-stone-900/95">
          <h2 id={titleId} className="text-lg font-bold text-stone-900 dark:text-white">{title}</h2>
          <IconButton icon="x" label={t('common.close')} onClick={onClose} />
        </div>
        <div className="p-5">{children}</div>
        {footer && <div className="sticky bottom-0 border-t border-stone-200 bg-white px-5 py-4 dark:border-stone-800 dark:bg-stone-900">{footer}</div>}
      </div>
    </div>,
    document.body,
  );
}

// ---------- Private photo (loaded through the API, never a public URL) ----------
export function PrivatePhoto({ load, alt, className = '', deps = [] }) {
  const { t } = useI18n();
  const [state, setState] = useState({ url: null, loading: true, failed: false });
  useEffect(() => {
    let alive = true;
    let created = null;
    setState({ url: null, loading: true, failed: false });
    load()
      .then((url) => {
        created = url;
        if (alive) setState({ url, loading: false, failed: !url });
      })
      .catch(() => alive && setState({ url: null, loading: false, failed: true }));
    return () => {
      alive = false;
      if (created && created.startsWith('blob:')) URL.revokeObjectURL(created);
    };
  }, deps); // eslint-disable-line react-hooks/exhaustive-deps

  if (state.loading) return <Skeleton className={className} />;
  if (state.failed) {
    return (
      <div className={`flex flex-col items-center justify-center gap-1 bg-stone-100 text-center text-xs text-stone-600 dark:bg-stone-800 dark:text-stone-400 ${className}`}>
        <Icon name="image" className="h-6 w-6" />
        <span className="px-2">{t('common.noPhoto')}</span>
      </div>
    );
  }
  return <img src={state.url} alt={alt} className={`object-cover ${className}`} />;
}
