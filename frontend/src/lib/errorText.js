// Turns ApiError codes into translated text.
export function errMsg(t, e) {
  const code = e?.code || 'unknown';
  const s = t(`errors.${code}`);
  return s === `errors.${code}` ? t('errors.unknown') : s;
}

/** { field: 'validation.key' } -> { field: 'translated text' } */
export function fieldErrors(t, e) {
  const out = {};
  Object.entries(e?.fields || {}).forEach(([k, v]) => {
    out[k] = t(v);
  });
  return out;
}
