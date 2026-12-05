// Checks that tr and en have the same keys and that every key used in src exists.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import tr from '../src/i18n/tr.js';
import en from '../src/i18n/en.js';

const flat = (o, p = '') => Object.entries(o).flatMap(([k, v]) => (typeof v === 'object' ? flat(v, `${p}${k}.`) : [`${p}${k}`]));
const TR = new Set(flat(tr));
const EN = new Set(flat(en));
const has = (set, k) => set.has(k) || (set.has(`${k}_one`) && set.has(`${k}_other`));

test('tr and en have identical keys', () => {
  assert.deepEqual([...TR].filter((k) => !EN.has(k)), [], 'missing in en');
  assert.deepEqual([...EN].filter((k) => !TR.has(k)), [], 'missing in tr');
});

test('every static key used in src exists', () => {
  const ns = 'common|nav|roles|auth|validation|errors|status|dashboard|care|plants|calendar|weather|photo|cases|expert|swap|settings|privacy|demo';
  const re = new RegExp(`['\`]((?:${ns})\\.[A-Za-z0-9_.]+)['\`]`, 'g');
  const files = [];
  const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).forEach((e) => {
    const p = path.join(d, e.name);
    if (e.isDirectory()) { if (e.name !== 'i18n') walk(p); } else if (/\.jsx?$/.test(e.name)) files.push(p);
  });
  // fileURLToPath works on Windows too (URL.pathname gives "/C:/..." there)
  walk(fileURLToPath(new URL('../src', import.meta.url)));
  const missing = new Set();
  for (const f of files) {
    for (const m of fs.readFileSync(f, 'utf8').matchAll(re)) {
      const k = m[1].replace(/\.$/, '');
      if (['photo.jpg', 'validation.key'].includes(k)) continue; // file name / comment, not keys
      if (!has(TR, k)) missing.add(`${k}  (${path.basename(f)})`);
    }
  }
  assert.deepEqual([...missing], []);
});

test('dynamic key families are complete', () => {
  const fam = {
    'care.action': ['water', 'fertilize', 'repot'], 'care.done': ['water', 'fertilize', 'repot'],
    'care.event': ['water', 'fertilize', 'repot'], 'care.next': ['water', 'fertilize', 'repot'], 'care.short': ['water', 'fertilize', 'repot'],
    'cases.outcomeShort': ['retake', 'unsupported', 'unavailable', 'inconclusive', 'provisional'],
    'cases.review': ['not_requested', 'requested', 'reviewed', 'another_photo_requested'],
    'cases.history': ['requested', 'response', 'another_photo', 'photo_replaced'],
    'cases.notice': ['n1', 'n2', 'n3', 'n4', 'n5'], 'cases.tips': ['t1', 't2', 't3', 't4', 't5'], 'cases.shareWhat': ['s1', 's2', 's3'],
    'photo.error': ['type', 'size', 'corrupt', 'empty'],
    'weather.reason': ['missing', 'stale', 'gap', 'timeout', 'provider_error'],
    'demo.weatherModes': ['normal', 'frost', 'heat', 'both', 'slow', 'error'],
    'swap.kind': ['seedling', 'seed', 'cutting'], 'swap.listingStatus': ['open', 'closed'],
    'swap.requestStatus': ['pending', 'accepted', 'declined', 'withdrawn'],
    roles: ['owner', 'expert'],
    errors: ['network', 'session_expired', 'forbidden', 'not_found', 'validation', 'invalid_credentials', 'too_many_attempts',
      'registration_failed', 'storage_full', 'plant_archived', 'plant_not_active', 'invalid_file', 'not_eligible',
      'expert_unavailable', 'not_shared', 'review_closed', 'feature_off', 'listing_closed',
      'provider_timeout', 'provider_error', 'bad_request', 'conflict', 'server_error', 'unknown'],
  };
  const missing = [];
  Object.entries(fam).forEach(([base, keys]) => keys.forEach((k) => !TR.has(`${base}.${k}`) && missing.push(`${base}.${k}`)));
  ['retake', 'unsupported', 'unavailable', 'inconclusive', 'provisional'].forEach((c) => ['title', 'text'].forEach((x) => !TR.has(`cases.outcome.${c}.${x}`) && missing.push(`cases.outcome.${c}.${x}`)));
  ['p1', 'p2', 'p3', 'p4', 'p5', 'p6'].forEach((p) => [p, `${p}Title`].forEach((x) => !TR.has(`privacy.${x}`) && missing.push(x)));
  assert.deepEqual(missing, []);
});
