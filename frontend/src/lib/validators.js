export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function isEmail(v) {
  return EMAIL_RE.test(String(v || '').trim());
}

/**
 * Swap texts must not contain phone numbers, home addresses or prices
 * (non-commercial exchange, city-level location only - FR-12).
 * Returns an i18n error key or null.
 */
export function swapTextProblem(text = '') {
  const t = String(text);
  const digitsOnly = t.replace(/[\s().-]/g, '');
  if (/\d{10,}/.test(digitsOnly) || /(\+?90)?\s*\(?0?5\d{2}\)?[\s.-]*\d{3}[\s.-]*\d{2}[\s.-]*\d{2}/.test(t)) return 'swap.err.phone';
  if (/\bTR\d{2}[\s\d]{16,}/i.test(t)) return 'swap.err.price';
  if (/(₺|\$|€|\btl\b|\blira\b|\bfiyat|\bücret|\bprice\b|\bpaid\b|\bsatılık|\bfor sale\b)/i.test(t)) return 'swap.err.price';
  if (/(\bmah(alle(si)?)?\.?\s|\bsokak|\bsk\.|\bcadde|\bcd\.|\bapt\b|\bapartman|\bdaire\b|\bno\s*:\s*\d|\bstreet\b|\bavenue\b)/i.test(t)) return 'swap.err.address';
  return null;
}
