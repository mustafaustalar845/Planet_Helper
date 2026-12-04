// Password policy: at least 15 characters, at most 128.
// No uppercase / symbol composition rules (by design). Paste is allowed.

export const PASSWORD_MIN = 15;
export const PASSWORD_MAX = 128;

const COMMON = ['password', 'sifre', 'şifre', 'qwerty', '123456', 'leafguard', 'abcdef', '111111'];

/** level: 0 = too short, 1 = weak, 2 = fair, 3 = strong */
export function passwordStrength(pw = '') {
  const len = [...pw].length;
  if (len < PASSWORD_MIN) return { level: 0, ok: false, len };
  if (len > PASSWORD_MAX) return { level: 0, ok: false, len, tooLong: true };

  const unique = new Set(pw.toLowerCase()).size;
  const classes = [/[a-zçğıöşü]/, /[A-ZÇĞİÖŞÜ]/, /\d/, /[^\p{L}\d]/u].filter((r) => r.test(pw)).length;
  const lower = pw.toLowerCase();
  const hasCommon = COMMON.some((w) => lower.includes(w));
  const repetitive = /(.)\1{3,}/.test(pw) || unique < 6;

  let level = 2;
  if (repetitive || (hasCommon && len < 20)) level = 1;
  else if (len >= 20 || (len >= 16 && classes >= 2 && unique >= 10)) level = 3;
  return { level, ok: true, len };
}
