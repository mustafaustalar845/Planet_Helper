// Unit tests for the business rules in src/lib (run: node --test tests/).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { addDays, addMonths, diffDays, localDate } from '../src/lib/dates.js';
import { wateringDue, dueStatus, validateInterval, dueTasks, projectCalendar } from '../src/lib/care.js';
import { evaluateForecast } from '../src/lib/advisories.js';
import { decideScreening, OUTCOMES, canRequestReview } from '../src/lib/screening.js';
import { passwordStrength } from '../src/lib/password.js';
import { swapTextProblem, isEmail } from '../src/lib/validators.js';

const H = 3600000;
// 2 Dec 2026 10:00 in Istanbul (UTC+3) = 07:00 UTC
const dec2 = Date.UTC(2026, 11, 2, 7, 0);

test('FR-04 example: watered local Dec 2 with a 3-day interval is due Dec 5', () => {
  const plant = { createdAt: dec2 - 30 * 24 * H, lastWateredAt: dec2, wateringIntervalDays: 3 };
  assert.equal(wateringDue(plant), '2026-12-05');
});

test('local date uses Europe/Istanbul, not UTC', () => {
  // 22:30 UTC on Dec 2 is already 01:30 on Dec 3 in Istanbul
  assert.equal(localDate(Date.UTC(2026, 11, 2, 22, 30)), '2026-12-03');
});

test('before the first watering, the creation date is used', () => {
  const plant = { createdAt: dec2, lastWateredAt: null, wateringIntervalDays: 10 };
  assert.equal(wateringDue(plant), '2026-12-12');
});

test('changing the interval recalculates from the latest watering', () => {
  const plant = { createdAt: dec2 - 99 * 24 * H, lastWateredAt: dec2, wateringIntervalDays: 3 };
  assert.equal(wateringDue({ ...plant, wateringIntervalDays: 7 }), '2026-12-09');
});

test('due status', () => {
  assert.deepEqual(dueStatus('2026-12-05', '2026-12-05'), { status: 'today', days: 0 });
  assert.deepEqual(dueStatus('2026-12-03', '2026-12-05'), { status: 'overdue', days: -2 });
  assert.equal(dueStatus('2026-12-09', '2026-12-05').status, 'upcoming');
});

test('archived plants are not in the due list or calendar', () => {
  const base = { createdAt: dec2 - 10 * 24 * H, lastWateredAt: dec2 - 5 * 24 * H, wateringIntervalDays: 2, name: 'x', location: 'indoor' };
  const plants = [{ ...base, id: 'a', archived: false }, { ...base, id: 'b', archived: true }];
  const tasks = dueTasks(plants, '2026-12-02');
  assert.deepEqual(tasks.map((t) => t.plant.id), ['a']);
  const cal = projectCalendar(plants, '2026-12-01', '2026-12-31', '2026-12-02');
  assert.ok(cal.every((e) => e.plant.id === 'a'));
});

test('interval must be a positive whole number of days', () => {
  assert.equal(validateInterval('3'), null);
  assert.equal(validateInterval('0'), 'validation.intervalRange');
  assert.equal(validateInterval('2.5'), 'validation.wholeDays');
  assert.equal(validateInterval('-1'), 'validation.wholeDays');
  assert.equal(validateInterval(''), 'validation.required');
  assert.equal(validateInterval('', { required: false }), null);
});

test('date arithmetic', () => {
  assert.equal(addDays('2026-12-30', 3), '2027-01-02');
  assert.equal(addMonths('2026-01-31', 1), '2026-02-28');
  assert.equal(diffDays('2026-12-01', '2026-12-05'), 4);
});

// ---------- weather advisories ----------
const now = Date.UTC(2026, 11, 2, 12, 0);
const samples = (temps, start = now) => temps.map((tempC, i) => ({ at: start + i * 3 * H, tempC }));

test('FR-06: 0 °C gives frost, 35 °C gives heat, one card per type', () => {
  const f = { fetchedAt: now, samples: samples([5, 0, -1, -2, 8, 35, 36, 20, 10]) };
  const r = evaluateForecast({ forecast: f, now, hasCity: true, hasActiveOutdoor: true });
  assert.equal(r.state, 'ok');
  assert.deepEqual(r.advisories.map((a) => a.type), ['frost', 'heat']);
  assert.equal(r.advisories[0].tempC, -2);
  assert.equal(r.advisories[0].at, now + 3 * H); // first sample at threshold
});

test('1 °C and 34 °C do not trigger', () => {
  const f = { fetchedAt: now, samples: samples([1, 1, 2, 34, 34, 10, 9, 8, 7]) };
  assert.deepEqual(evaluateForecast({ forecast: f, now, hasCity: true, hasActiveOutdoor: true }).advisories, []);
});

test('indoor-only account and no city produce no cards', () => {
  const f = { fetchedAt: now, samples: samples([-5, -5, -5, -5, -5, -5, -5, -5, -5]) };
  assert.equal(evaluateForecast({ forecast: f, now, hasCity: true, hasActiveOutdoor: false }).state, 'no_outdoor');
  assert.equal(evaluateForecast({ forecast: f, now, hasCity: false, hasActiveOutdoor: true }).state, 'no_city');
});

test('NFR-03: forecast older than 3 hours is unavailable, no card', () => {
  const f = { fetchedAt: now - 3 * H - 60000, samples: samples([-5, -5, -5, -5, -5, -5, -5, -5, -5, -5], now - 3 * H) };
  const r = evaluateForecast({ forecast: f, now, hasCity: true, hasActiveOutdoor: true });
  assert.equal(r.state, 'unavailable');
  assert.equal(r.reason, 'stale');
  assert.deepEqual(r.advisories, []);
});

test('forecast fetched 2 h ago that still covers 24 h is used', () => {
  const f = { fetchedAt: now - 2 * H, samples: samples(Array(12).fill(10), now - 3 * H) };
  assert.equal(evaluateForecast({ forecast: f, now, hasCity: true, hasActiveOutdoor: true }).state, 'ok');
});

test('a forecast with a gap in the next 24 h is unavailable', () => {
  const f = { fetchedAt: now, samples: samples([10, 10, 10]) };
  assert.equal(evaluateForecast({ forecast: f, now, hasCity: true, hasActiveOutdoor: true }).reason, 'gap');
  assert.equal(evaluateForecast({ forecast: null, now, hasCity: true, hasActiveOutdoor: true }).reason, 'missing');
});

// ---------- screening decision table ----------
test('decision table D1-D6 in order', () => {
  const all = { fileValid: true, imageUsable: true, speciesSupported: true, modelReady: true, resultAdequate: true };
  assert.equal(decideScreening({ ...all, fileValid: false, imageUsable: false }), 'D1');
  assert.equal(decideScreening({ ...all, imageUsable: false, speciesSupported: false }), 'D2');
  assert.equal(decideScreening({ ...all, speciesSupported: false, modelReady: false }), 'D3');
  assert.equal(decideScreening({ ...all, modelReady: false, resultAdequate: false }), 'D4');
  assert.equal(decideScreening({ ...all, resultAdequate: false }), 'D5');
  assert.equal(decideScreening(all), 'D6');
  assert.equal(OUTCOMES.D4, 'unavailable');
});

test('expert request eligibility: single active request, not on retake', () => {
  const c = (code, status) => ({ outcome: { code }, review: { status } });
  assert.equal(canRequestReview(c('unavailable', 'not_requested')), true);
  assert.equal(canRequestReview(c('unavailable', 'requested')), false);
  assert.equal(canRequestReview(c('unavailable', 'another_photo_requested')), false);
  assert.equal(canRequestReview(c('retake', 'not_requested')), false);
  assert.equal(canRequestReview(c('unsupported', 'reviewed')), true);
});

// ---------- password + text checks ----------
test('password: 15 characters minimum, no composition rules', () => {
  assert.equal(passwordStrength('abcdefghijklmn').ok, false); // 14
  assert.equal(passwordStrength('yesil yaprak ve').ok, true); // 15, lowercase only
  assert.equal(passwordStrength('leafguard-demo-2026').ok, true);
  assert.equal(passwordStrength('aaaaaaaaaaaaaaaa').level, 1);
  assert.equal(passwordStrength('x'.repeat(129)).ok, false);
});

test('swap texts block phone numbers, addresses and prices', () => {
  assert.equal(swapTextProblem('0532 123 45 67 ara'), 'swap.err.phone');
  assert.equal(swapTextProblem('+90 532 1234567'), 'swap.err.phone');
  assert.equal(swapTextProblem('Tanesi 50 TL'), 'swap.err.price');
  assert.equal(swapTextProblem('Fiyat konuşulur'), 'swap.err.price');
  assert.equal(swapTextProblem('Atatürk Cad. no: 12'), 'swap.err.address');
  assert.equal(swapTextProblem('Kadıköy iskelesinde buluşalım, 3 fide'), null);
  assert.equal(isEmail('a@b.co'), true);
  assert.equal(isEmail('a@b'), false);
});
