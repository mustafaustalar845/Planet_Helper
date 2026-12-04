// Gallery picker that validates (JPEG/PNG, max 5 MiB, decodable) and
// re-encodes the photo in the browser, so EXIF / GPS data is removed before upload.
import { useEffect, useRef, useState } from 'react';
import { ACCEPT, prepareImage } from '../lib/image';
import { useI18n } from '../i18n/I18nProvider';
import { Button } from './ui';
import Icon from './Icon';

export default function PhotoPicker({ value, onChange, existingUrl, onRemoveExisting, disabled, label }) {
  const { t } = useI18n();
  const inputRef = useRef(null);
  const [preview, setPreview] = useState(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!value) {
      setPreview(null);
      return undefined;
    }
    const url = URL.createObjectURL(value.blob);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [value]);

  const pick = async (file) => {
    if (!file) return;
    setError(null);
    setBusy(true);
    const res = await prepareImage(file);
    setBusy(false);
    if (inputRef.current) inputRef.current.value = '';
    if (!res.ok) {
      setError(t(`photo.error.${res.reason}`));
      onChange(null);
      return;
    }
    onChange(res);
  };

  const shown = preview || existingUrl;
  return (
    <div>
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex h-24 w-24 items-center justify-center overflow-hidden rounded-2xl border border-dashed border-stone-300 bg-stone-50 dark:border-stone-600 dark:bg-stone-800">
          {shown ? <img src={shown} alt={t('photo.previewAlt')} className="h-full w-full object-cover" /> : <Icon name="image" className="h-8 w-8 text-stone-400" />}
        </div>
        <div className="flex flex-col gap-2">
          <input ref={inputRef} type="file" accept={ACCEPT} className="sr-only" tabIndex={-1} aria-hidden="true" onChange={(e) => pick(e.target.files?.[0])} />
          <Button variant="secondary" size="sm" icon="image" loading={busy} disabled={disabled} onClick={() => inputRef.current?.click()}>
            {label || t('photo.chooseFromGallery')}
          </Button>
          {(value || existingUrl) && (
            <Button variant="ghost" size="sm" icon="trash" disabled={disabled} onClick={() => { onChange(null); if (!value) onRemoveExisting?.(); }}>
              {t('photo.remove')}
            </Button>
          )}
        </div>
      </div>
      <p className="mt-2 text-xs text-stone-600 dark:text-stone-400">{t('photo.rules')}</p>
      {error && <p role="alert" className="mt-1 flex items-center gap-1 text-xs font-medium text-coral-800 dark:text-coral-300"><Icon name="alert" className="h-3.5 w-3.5" />{error}</p>}
    </div>
  );
}
