// Calendar-date helpers. Care dates use the local date in Europe/Istanbul
// (requirements.md, "Data and state conventions"). A calendar date is a
// "YYYY-MM-DD" string; arithmetic is done in UTC so it never shifts.

import { clock } from './clock.js';

export const TZ = 'Europe/Istanbul';

const partsFmt = new Intl.DateTimeFormat('en-US', {
  timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit',
});

/** Local Istanbul calendar date of a timestamp (ms or ISO string). */
export function localDate(ts) {
  const parts = Object.fromEntries(partsFmt.formatToParts(new Date(ts)).map((p) => [p.type, p.value]));
  return `${parts.year}-${parts.month}-${parts.day}`;
}

export function todayLocal() {
  return localDate(clock.now());
}

function toUTC(ymd) {
  const [y, m, d] = ymd.split('-').map(Number);
  return Date.UTC(y, m - 1, d);
}

function fromUTC(ms) {
  return new Date(ms).toISOString().slice(0, 10);
}

export function addDays(ymd, n) {
  return fromUTC(toUTC(ymd) + n * 86400000);
}

export function addMonths(ymd, n) {
  const [y, m, d] = ymd.split('-').map(Number);
  const target = new Date(Date.UTC(y, m - 1 + n, 1));
  const lastDay = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
  target.setUTCDate(Math.min(d, lastDay));
  return fromUTC(target.getTime());
}

/** b - a in whole days */
export function diffDays(a, b) {
  return Math.round((toUTC(b) - toUTC(a)) / 86400000);
}

const LOCALES = { tr: 'tr-TR', en: 'en-GB' };
export const localeOf = (lang) => LOCALES[lang] || 'tr-TR';

/** Format a calendar date (YYYY-MM-DD). */
export function formatDay(ymd, lang, opts = { day: 'numeric', month: 'long' }) {
  return new Date(toUTC(ymd) + 12 * 3600000).toLocaleDateString(localeOf(lang), { ...opts, timeZone: 'UTC' });
}

/** Format a timestamp as local Istanbul date and time. */
export function formatDateTime(ts, lang) {
  return new Date(ts).toLocaleString(localeOf(lang), {
    timeZone: TZ, day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit',
  });
}

export function formatTime(ts, lang) {
  return new Date(ts).toLocaleTimeString(localeOf(lang), { timeZone: TZ, hour: '2-digit', minute: '2-digit' });
}

/** Monday-first 6x7 grid of calendar dates for a month (month is 1-12). */
export function monthGrid(year, month) {
  const first = Date.UTC(year, month - 1, 1);
  const weekday = (new Date(first).getUTCDay() + 6) % 7; // Monday = 0
  const start = fromUTC(first - weekday * 86400000);
  return Array.from({ length: 42 }, (_, i) => addDays(start, i));
}
