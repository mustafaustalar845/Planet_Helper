// In-browser demo backend. It enforces the same rules the real backend must:
// ownership checks, roles, idempotency keys, screening decision table,
// forecast freshness and photo revocation. Backend-only behaviour such as
// sending e-mails, moderation and real model inference is SIMULATED here.

import { ApiError } from '../errors';
import { emit } from '../events';
import { clock } from '../../lib/clock';
import { shortId, uuid } from '../../lib/id';
import { validateInterval } from '../../lib/care';
import { evaluateForecast, MAX_AGE_MS, SAMPLE_STEP_MS } from '../../lib/advisories';
import { decideScreening, OUTCOMES, canRequestReview } from '../../lib/screening';
import { PASSWORD_MAX, PASSWORD_MIN } from '../../lib/password';
import { isEmail, swapTextProblem } from '../../lib/validators';
import { blobToDataUrl, MAX_BYTES, prepareImage } from '../../lib/image';
import { speciesById, UNKNOWN_SPECIES } from '../../lib/species';
import { cityById } from '../../lib/cities';
import { getDemo, getImage, putImage, readDb, removeImage, setDemo, tokenStore, wipeAll, writeDb } from './store';
import { buildSeed, DEMO_ACCOUNTS } from './seed';
import { hashPassword } from './crypto';

const H = 3600000;
const SESSION_MS = 8 * H;
const LOCK_AFTER = 5;
const LOCK_MS = 30 * 1000;
const PURGE_AFTER_MS = 24 * H;
const PROVIDER_TIMEOUT_MS = 3000;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const clone = (x) => (x === undefined ? x : JSON.parse(JSON.stringify(x)));

let seeding = null;
async function loadDb() {
  const db = readDb();
  if (db) return db;
  if (!seeding) {
    seeding = buildSeed().then((seed) => {
      writeDb(seed);
      return seed;
    }).finally(() => { seeding = null; });
  }
  await seeding;
  return readDb();
}

function runPurge(db) {
  const now = clock.now();
  const keep = [];
  db.purgeQueue.forEach((item) => {
    if (item.purgeAt <= now) removeImage(item.imageId);
    else keep.push(item);
  });
  db.purgeQueue = keep;
}

function revokeImage(db, imageId) {
  if (imageId) db.purgeQueue.push({ imageId, purgeAt: clock.now() + PURGE_AFTER_MS });
}

function currentUser(db) {
  const token = tokenStore.get();
  const s = token && db.sessions[token];
  if (!s || s.exp <= clock.now()) return null;
  return db.users.find((u) => u.id === s.userId) || null;
}

/** Wraps every endpoint: latency, offline simulation, auth, role check, atomic save. */
async function call(fn, { auth = true, role = null, delay = 280, write = true } = {}) {
  await sleep(delay);
  const demo = getDemo();
  if (demo.offline || (typeof navigator !== 'undefined' && navigator.onLine === false)) {
    throw new ApiError('network', 0);
  }
  const db = await loadDb();
  const queued = db.purgeQueue.length;
  runPurge(db);
  if (db.purgeQueue.length !== queued) writeDb(db); // purge is saved even if this request fails
  let user = null;
  if (auth) {
    user = currentUser(db);
    if (!user) {
      if (tokenStore.get()) {
        tokenStore.clear();
        emit('unauthorized');
      }
      throw new ApiError('session_expired', 401);
    }
    if (role && user.role !== role) throw new ApiError('forbidden', 403);
  }
  const newImages = [];
  const ctx = {
    saveImage(dataUrl) {
      const id = shortId('img');
      putImage(id, dataUrl);
      newImages.push(id);
      return id;
    },
  };
  let result;
  try {
    result = await fn(db, user, ctx);
    writeDb(db); // atomic: a failed write leaves no partial records
  } catch (e) {
    newImages.forEach(removeImage); // no orphan photos (NFR-08)
    throw e;
  }
  if (write && demo.dropNext) {
    setDemo({ dropNext: false });
    throw new ApiError('network', 0, { dropped: true });
  }
  return clone(result);
}

const publicUser = (u) => ({ id: u.id, email: u.email, role: u.role, displayName: u.displayName, cityId: u.cityId, createdAt: u.createdAt });
const alias = (userId) => `#${userId.replace(/[^a-z0-9]/gi, '').slice(-4).toUpperCase()}`;

function ownPlant(db, user, id) {
  const p = db.plants.find((x) => x.id === id && x.ownerId === user.id);
  if (!p) throw new ApiError('not_found', 404); // never reveal other owners' records
  return p;
}

function ownCase(db, user, id) {
  const c = db.cases.find((x) => x.id === id && x.ownerId === user.id);
  if (!c) throw new ApiError('not_found', 404);
  return c;
}

function plantOut(p) {
  const { photoId, ...rest } = p;
  return { ...rest, hasPhoto: !!photoId };
}

function caseOut(c, db) {
  const plant = db.plants.find((p) => p.id === c.plantId);
  return {
    id: c.id, plantId: c.plantId, plantName: plant?.name || c.plantName, plantArchived: !!plant?.archived,
    speciesId: c.speciesId, location: c.location, createdAt: c.createdAt,
    photoCount: c.photos.length, lastPhotoAt: c.photos[c.photos.length - 1]?.at,
    outcome: c.outcome, review: c.review,
  };
}

function validatePlantInput(d) {
  const errors = {};
  const name = String(d.name || '').trim();
  if (!name) errors.name = 'validation.required';
  else if (name.length > 40) errors.name = 'validation.max40';
  if (!['indoor', 'outdoor'].includes(d.location)) errors.location = 'validation.required';
  if (d.speciesId !== UNKNOWN_SPECIES && !speciesById(d.speciesId)) errors.speciesId = 'validation.required';
  const iv = validateInterval(d.wateringIntervalDays);
  if (iv) errors.wateringIntervalDays = iv;
  if (!['manual', 'suggested'].includes(d.intervalSource)) errors.wateringIntervalDays = 'validation.required';
  const fe = validateInterval(d.fertilizeEveryDays, { required: false });
  if (fe) errors.fertilizeEveryDays = fe;
  const re = validateInterval(d.repotEveryMonths, { required: false, max: 36 });
  if (re) errors.repotEveryMonths = re;
  if (String(d.note || '').length > 500) errors.note = 'validation.max500';
  if (Object.keys(errors).length) throw new ApiError('validation', 422, { fields: errors });
  return {
    name, location: d.location, speciesId: d.speciesId,
    wateringIntervalDays: Number(d.wateringIntervalDays), intervalSource: d.intervalSource,
    fertilizeEveryDays: d.fertilizeEveryDays ? Number(d.fertilizeEveryDays) : null,
    repotEveryMonths: d.repotEveryMonths ? Number(d.repotEveryMonths) : null,
    note: String(d.note || '').trim(),
  };
}

async function serverImage(file) {
  // Server side check again: type, size, decodable; then re-encode (strips metadata).
  if (!file || !['image/jpeg', 'image/png'].includes(file.type) || file.size > MAX_BYTES) {
    throw new ApiError('invalid_file', 422, { reason: file && file.size > MAX_BYTES ? 'size' : 'type' });
  }
  const prepared = await prepareImage(file);
  if (!prepared.ok) throw new ApiError('invalid_file', 422, { reason: prepared.reason });
  return { ...prepared, dataUrl: await blobToDataUrl(prepared.blob) };
}

async function simulateUpload(onProgress) {
  for (let i = 1; i <= 10; i++) {
    await sleep(90);
    if (onProgress) onProgress(i / 10);
  }
}

function screen(db, c, img) {
  const demo = getDemo();
  const species = speciesById(c.speciesId);
  const imageUsable = demo.imageQuality === 'unusable'
    ? false
    : Math.min(img.width, img.height) >= 256 && img.brightness >= 25 && img.brightness <= 235;
  const rule = decideScreening({
    fileValid: true,
    imageUsable,
    speciesSupported: !!species?.screening,
    modelReady: demo.modelMode === 'test',
    resultAdequate: demo.modelResult === 'adequate',
  });
  const simulated = demo.modelMode === 'test' && (rule === 'D5' || rule === 'D6');
  return {
    rule, code: OUTCOMES[rule], at: clock.now(),
    modelVersion: simulated ? 'sim-0.1-test' : null,
    label: rule === 'D6' ? 'SIM_CLASS_A' : null,
    simulated,
  };
}

// ---------- weather provider simulation ----------
function istanbulHour(ts) {
  return (new Date(ts).getUTCHours() + 3) % 24;
}

function generateSamples(mode, now) {
  const start = Math.floor(now / SAMPLE_STEP_MS) * SAMPLE_STEP_MS;
  const profile = { normal: [9, 4], frost: [2, 4], heat: [30, 6], both: [17, 19] }[mode] || [9, 4];
  const [base, amp] = profile;
  return Array.from({ length: 40 }, (_, i) => {
    const at = start + i * SAMPLE_STEP_MS;
    const h = istanbulHour(at);
    const tempC = Math.round(base + amp * Math.sin(((h - 9) / 24) * 2 * Math.PI));
    return { at, tempC };
  });
}

async function provider(mode, now) {
  if (mode === 'slow') {
    await sleep(PROVIDER_TIMEOUT_MS); // provider is slower than the timeout
    throw new ApiError('provider_timeout', 504);
  }
  await sleep(250);
  if (mode === 'error') throw new ApiError('provider_error', 502);
  return { fetchedAt: now, samples: generateSamples(mode, now) };
}

function eventsUpdate(p, type, at) {
  const field = { water: 'lastWateredAt', fertilize: 'lastFertilizedAt', repot: 'lastRepottedAt' }[type];
  if (!p[field] || at > p[field]) p[field] = at;
}

export const mockApi = {
  isMock: true,

  // ---------------- auth ----------------
  register: ({ email, password, kvkkAck }) => call(async (db) => {
    const e = String(email || '').trim().toLowerCase();
    if (!isEmail(e)) throw new ApiError('validation', 422, { fields: { email: 'validation.email' } });
    const len = [...String(password || '')].length;
    if (len < PASSWORD_MIN || len > PASSWORD_MAX) throw new ApiError('validation', 422, { fields: { password: 'validation.passwordMin' } });
    if (!kvkkAck) throw new ApiError('validation', 422, { fields: { kvkk: 'validation.kvkk' } });
    if (db.users.some((u) => u.email === e)) throw new ApiError('registration_failed', 409);
    // Role always "owner": an expert can only be provisioned by an administrator (FR-01).
    const salt = shortId('s');
    const user = {
      id: shortId('u'), email: e, role: 'owner', displayName: e.split('@')[0].slice(0, 20),
      cityId: null, salt, passwordHash: await hashPassword(password, salt), createdAt: clock.now(),
    };
    db.users.push(user);
    const token = uuid();
    db.sessions[token] = { userId: user.id, exp: clock.now() + SESSION_MS };
    return { token, user: publicUser(user) };
  }, { auth: false, write: false }),

  login: ({ email, password }) => call(async (db) => {
    const e = String(email || '').trim().toLowerCase();
    const now = clock.now();
    const att = db.loginAttempts[e] || { count: 0, lockedUntil: 0 };
    if (att.lockedUntil > now) {
      throw new ApiError('too_many_attempts', 429, { retryAfter: Math.ceil((att.lockedUntil - now) / 1000) });
    }
    const user = db.users.find((u) => u.email === e);
    const ok = user && (await hashPassword(String(password || ''), user.salt)) === user.passwordHash;
    if (!ok) {
      att.count += 1;
      if (att.count >= LOCK_AFTER) {
        att.count = 0;
        att.lockedUntil = now + LOCK_MS;
      }
      db.loginAttempts[e] = att;
      writeDb(db); // keep the counter even though we throw
      if (att.lockedUntil > now) throw new ApiError('too_many_attempts', 429, { retryAfter: Math.ceil(LOCK_MS / 1000) });
      throw new ApiError('invalid_credentials', 401); // one generic message
    }
    delete db.loginAttempts[e];
    const token = uuid();
    db.sessions[token] = { userId: user.id, exp: now + SESSION_MS };
    return { token, user: publicUser(user) };
  }, { auth: false, write: false }),

  logout: () => call(async (db) => {
    delete db.sessions[tokenStore.get()];
    return true;
  }, { write: false, delay: 100 }),

  me: () => call(async (db, user) => publicUser(user), { write: false, delay: 120 }),

  requestPasswordReset: ({ email }) => call(async (db) => {
    const e = String(email || '').trim().toLowerCase();
    const user = db.users.find((u) => u.email === e);
    let demoToken = null;
    if (user) {
      demoToken = uuid();
      db.resetTokens[demoToken] = { userId: user.id, exp: clock.now() + H };
    }
    // Same answer whether or not the account exists. E-mail sending is SIMULATED:
    // the demo returns the link so it can be tested without a mail server.
    return { ok: true, demoToken };
  }, { auth: false, write: false }),

  resetPassword: ({ token, password }) => call(async (db) => {
    const r = db.resetTokens[token];
    if (!r || r.exp < clock.now()) throw new ApiError('reset_invalid', 400);
    const len = [...String(password || '')].length;
    if (len < PASSWORD_MIN || len > PASSWORD_MAX) throw new ApiError('validation', 422, { fields: { password: 'validation.passwordMin' } });
    const user = db.users.find((u) => u.id === r.userId);
    user.salt = shortId('s');
    user.passwordHash = await hashPassword(password, user.salt);
    delete db.resetTokens[token];
    Object.keys(db.sessions).forEach((k) => db.sessions[k].userId === user.id && delete db.sessions[k]);
    return { ok: true };
  }, { auth: false, write: false }),

  changePassword: ({ current, next }) => call(async (db, user) => {
    const u = db.users.find((x) => x.id === user.id);
    if ((await hashPassword(String(current || ''), u.salt)) !== u.passwordHash) {
      throw new ApiError('validation', 422, { fields: { current: 'validation.currentPassword' } });
    }
    const len = [...String(next || '')].length;
    if (len < PASSWORD_MIN || len > PASSWORD_MAX) throw new ApiError('validation', 422, { fields: { next: 'validation.passwordMin' } });
    u.salt = shortId('s');
    u.passwordHash = await hashPassword(next, u.salt);
    const mine = tokenStore.get();
    Object.keys(db.sessions).forEach((k) => k !== mine && db.sessions[k].userId === u.id && delete db.sessions[k]);
    return { ok: true };
  }),

  deleteAccount: ({ password }) => call(async (db, user) => {
    const u = db.users.find((x) => x.id === user.id);
    if ((await hashPassword(String(password || ''), u.salt)) !== u.passwordHash) {
      throw new ApiError('validation', 422, { fields: { password: 'validation.currentPassword' } });
    }
    db.cases.filter((c) => c.ownerId === u.id).forEach((c) => c.photos.forEach((p) => revokeImage(db, p.id)));
    db.plants.filter((p) => p.ownerId === u.id).forEach((p) => p.photoId && removeImage(p.photoId));
    db.listings.filter((l) => l.ownerId === u.id).forEach((l) => l.photoId && removeImage(l.photoId));
    const myListings = new Set(db.listings.filter((l) => l.ownerId === u.id).map((l) => l.id));
    const goneRequests = new Set(db.requests.filter((r) => r.requesterId === u.id || myListings.has(r.listingId)).map((r) => r.id));
    db.cases = db.cases.filter((c) => c.ownerId !== u.id);
    db.plants = db.plants.filter((p) => p.ownerId !== u.id);
    db.careEvents = db.careEvents.filter((e) => e.ownerId !== u.id);
    db.listings = db.listings.filter((l) => l.ownerId !== u.id);
    db.requests = db.requests.filter((r) => !goneRequests.has(r.id));
    db.messages = db.messages.filter((m) => !goneRequests.has(m.requestId));
    db.blocks = db.blocks.filter((b) => b.by !== u.id && b.userId !== u.id);
    db.users = db.users.filter((x) => x.id !== u.id);
    Object.keys(db.sessions).forEach((k) => db.sessions[k].userId === u.id && delete db.sessions[k]);
    return { ok: true };
  }),

  updateProfile: ({ cityId, displayName }) => call(async (db, user) => {
    const u = db.users.find((x) => x.id === user.id);
    if (cityId !== undefined) {
      if (cityId !== null && !cityById(cityId)) throw new ApiError('validation', 422, { fields: { cityId: 'validation.required' } });
      u.cityId = cityId;
    }
    if (displayName !== undefined) {
      const n = String(displayName).trim();
      if (!n || n.length > 30) throw new ApiError('validation', 422, { fields: { displayName: 'validation.required' } });
      u.displayName = n;
    }
    return publicUser(u);
  }),

  // ---------------- plants ----------------
  listPlants: () => call(async (db, user) => db.plants.filter((p) => p.ownerId === user.id).map(plantOut), { role: 'owner', write: false }),

  getPlant: (id) => call(async (db, user) => plantOut(ownPlant(db, user, id)), { role: 'owner', write: false }),

  createPlant: (data) => call(async (db, user, ctx) => {
    const clean = validatePlantInput(data);
    let photoId = null;
    if (data.photo) photoId = ctx.saveImage((await serverImage(data.photo)).dataUrl);
    const now = clock.now();
    const p = {
      id: shortId('p'), ownerId: user.id, ...clean, photoId, archived: false,
      createdAt: now, updatedAt: now, lastWateredAt: null, lastFertilizedAt: null, lastRepottedAt: null,
    };
    db.plants.push(p);
    return plantOut(p);
  }, { role: 'owner' }),

  updatePlant: (id, data) => call(async (db, user, ctx) => {
    const p = ownPlant(db, user, id);
    const clean = validatePlantInput(data);
    if (data.photo) {
      const newId = ctx.saveImage((await serverImage(data.photo)).dataUrl);
      if (p.photoId) removeImage(p.photoId);
      p.photoId = newId;
    } else if (data.removePhoto && p.photoId) {
      removeImage(p.photoId);
      p.photoId = null;
    }
    Object.assign(p, clean, { updatedAt: clock.now() });
    return plantOut(p);
  }, { role: 'owner' }),

  archivePlant: (id) => call(async (db, user) => {
    const p = ownPlant(db, user, id);
    p.archived = true; // linked cases stay accessible (FR-02)
    p.updatedAt = clock.now();
    return plantOut(p);
  }, { role: 'owner' }),

  restorePlant: (id) => call(async (db, user) => {
    const p = ownPlant(db, user, id);
    p.archived = false;
    p.updatedAt = clock.now();
    return plantOut(p);
  }, { role: 'owner' }),

  getPlantPhoto: (id) => call(async (db, user) => {
    const p = ownPlant(db, user, id);
    return p.photoId ? getImage(p.photoId) : null;
  }, { role: 'owner', write: false, delay: 60 }),

  // ---------------- care ----------------
  listCareEvents: (plantId) => call(async (db, user) => {
    ownPlant(db, user, plantId);
    return db.careEvents.filter((e) => e.plantId === plantId).sort((a, b) => b.at - a.at).slice(0, 50);
  }, { role: 'owner', write: false }),

  logCare: (plantId, { type, idempotencyKey }) => call(async (db, user) => {
    if (!['water', 'fertilize', 'repot'].includes(type)) throw new ApiError('validation', 422);
    const key = `care:${user.id}:${idempotencyKey}`;
    if (idempotencyKey && db.idem[key]) {
      // Retried request: return the already-recorded event, no duplicate (FR-04)
      const ev = db.careEvents.find((e) => e.id === db.idem[key]);
      return { event: ev, plant: plantOut(ownPlant(db, user, plantId)), duplicate: true };
    }
    const p = ownPlant(db, user, plantId);
    if (p.archived) throw new ApiError('plant_archived', 409);
    const ev = { id: shortId('ev'), plantId, ownerId: user.id, type, at: clock.now() };
    db.careEvents.push(ev);
    if (idempotencyKey) db.idem[key] = ev.id;
    eventsUpdate(p, type, ev.at);
    return { event: ev, plant: plantOut(p), duplicate: false };
  }, { role: 'owner' }),

  // ---------------- weather ----------------
  getWeather: ({ refresh = false } = {}) => call(async (db, user) => {
    const city = cityById(user.cityId);
    const hasActiveOutdoor = db.plants.some((p) => p.ownerId === user.id && !p.archived && p.location === 'outdoor');
    const base = { cityId: city?.id || null, cityName: city?.name || null, source: 'OpenWeather', demoData: true };
    const now = clock.now();
    const pre = evaluateForecast({ forecast: null, now, hasCity: !!city, hasActiveOutdoor });
    if (pre.state === 'no_city' || pre.state === 'no_outdoor') return { ...base, ...pre };

    let cache = db.weatherCache[city.id] || null;
    let fromCache = false;
    let reason = null;
    const needFetch = refresh || !cache || now - cache.fetchedAt > H;
    if (needFetch) {
      try {
        cache = await provider(getDemo().weatherMode, now);
        db.weatherCache[city.id] = cache;
      } catch (e) {
        reason = e.code === 'provider_timeout' ? 'timeout' : 'provider_error';
        fromCache = !!cache;
      }
    } else {
      fromCache = true;
    }
    const res = evaluateForecast({ forecast: cache, now, hasCity: true, hasActiveOutdoor: true });
    const outdoor = db.plants.filter((p) => p.ownerId === user.id && !p.archived && p.location === 'outdoor').map((p) => p.name);
    const samples = res.state === 'ok' ? cache.samples.filter((s) => s.at >= now - SAMPLE_STEP_MS && s.at <= now + 24 * H) : [];
    return {
      ...base, ...res, providerProblem: reason,
      fromCache, fetchedAt: cache?.fetchedAt || null,
      ageMinutes: cache ? Math.round((now - cache.fetchedAt) / 60000) : null,
      maxAgeHours: MAX_AGE_MS / H, affectedPlants: outdoor, samples,
    };
  }, { role: 'owner', delay: 200, write: false }),

  // ---------------- photo cases ----------------
  listCases: () => call(async (db, user) => db.cases.filter((c) => c.ownerId === user.id).sort((a, b) => b.createdAt - a.createdAt).map((c) => caseOut(c, db)), { role: 'owner', write: false }),

  getCase: (id) => call(async (db, user) => caseOut(ownCase(db, user, id), db), { role: 'owner', write: false }),

  getCasePhoto: (id) => call(async (db, user) => {
    const c = ownCase(db, user, id);
    const last = c.photos[c.photos.length - 1];
    return last ? getImage(last.id) : null;
  }, { role: 'owner', write: false, delay: 80 }),

  createCase: ({ plantId, file, submissionKey, onProgress }) => call(async (db, user, ctx) => {
    const key = `case:${user.id}:${submissionKey}`;
    if (db.idem[key]) {
      const existing = db.cases.find((c) => c.id === db.idem[key]);
      if (existing) return { ...caseOut(existing, db), duplicate: true }; // one case per submission key
    }
    const p = ownPlant(db, user, plantId);
    if (p.archived) throw new ApiError('plant_not_active', 409);
    const img = await serverImage(file); // D1: invalid -> error, no case
    await simulateUpload(onProgress);
    const imageId = ctx.saveImage(img.dataUrl);
    const now = clock.now();
    const c = {
      id: shortId('c'), ownerId: user.id, plantId: p.id, plantName: p.name, speciesId: p.speciesId, location: p.location,
      createdAt: now, photos: [{ id: imageId, at: now, width: img.width, height: img.height, submissionKey }],
      outcome: null, review: { status: 'not_requested', history: [] },
    };
    c.outcome = screen(db, c, img);
    db.cases.push(c);
    db.idem[key] = c.id;
    return { ...caseOut(c, db), duplicate: false };
  }, { role: 'owner' }),

  replaceCasePhoto: (id, { file, submissionKey, onProgress }) => call(async (db, user, ctx) => {
    const c = ownCase(db, user, id);
    const key = `photo:${user.id}:${submissionKey}`;
    if (db.idem[key]) return { ...caseOut(c, db), duplicate: true };
    const p = db.plants.find((x) => x.id === c.plantId);
    if (!p || p.archived) throw new ApiError('plant_not_active', 409);
    const img = await serverImage(file);
    await simulateUpload(onProgress);
    const imageId = ctx.saveImage(img.dataUrl);
    c.photos.forEach((ph) => revokeImage(db, ph.id)); // keep only the latest photo
    c.photos = [{ id: imageId, at: clock.now(), width: img.width, height: img.height, submissionKey }];
    c.outcome = screen(db, c, img);
    if (c.review.status === 'another_photo_requested') {
      c.review.status = 'requested';
      c.review.history.push({ type: 'photo_replaced', at: clock.now() });
    }
    db.idem[key] = c.id;
    return { ...caseOut(c, db), duplicate: false };
  }, { role: 'owner' }),

  deleteCase: (id) => call(async (db, user) => {
    const c = ownCase(db, user, id);
    // Access ends immediately (owner view + expert queue); the photo copy is purged within 24 h.
    c.photos.forEach((ph) => revokeImage(db, ph.id));
    db.cases = db.cases.filter((x) => x.id !== c.id);
    return { ok: true };
  }, { role: 'owner' }),

  requestReview: (id, { consent, note }) => call(async (db, user) => {
    if (!getDemo().expertEnabled) throw new ApiError('expert_unavailable', 503);
    if (!consent) throw new ApiError('validation', 422, { fields: { consent: 'validation.consent' } });
    const c = ownCase(db, user, id);
    if (c.review.status === 'requested' || c.review.status === 'another_photo_requested') {
      return { ...caseOut(c, db), duplicate: true }; // single active request
    }
    if (!canRequestReview(c)) throw new ApiError('not_eligible', 409);
    c.review.status = 'requested';
    c.review.history.push({ type: 'requested', at: clock.now(), note: String(note || '').slice(0, 500) });
    return { ...caseOut(c, db), duplicate: false };
  }, { role: 'owner' }),

  // ---------------- expert ----------------
  expertQueue: () => call(async (db) => {
    if (!getDemo().expertEnabled) throw new ApiError('expert_unavailable', 503);
    return db.cases.filter((c) => c.review.status === 'requested').map((c) => {
      const req = [...c.review.history].reverse().find((h) => h.type === 'requested');
      return { id: c.id, speciesId: c.speciesId, location: c.location, ownerAlias: alias(c.ownerId), requestedAt: req?.at || c.createdAt, outcomeCode: c.outcome?.code };
    }).sort((a, b) => a.requestedAt - b.requestedAt);
  }, { role: 'expert', write: false }),

  expertCase: (id) => call(async (db) => {
    const c = db.cases.find((x) => x.id === id);
    if (!c) throw new ApiError('not_found', 404);
    if (c.review.status !== 'requested') throw new ApiError('not_shared', 403);
    const req = [...c.review.history].reverse().find((h) => h.type === 'requested');
    return {
      id: c.id, speciesId: c.speciesId, location: c.location, ownerAlias: alias(c.ownerId),
      requestedAt: req?.at, note: req?.note || '', outcome: c.outcome,
      history: c.review.history.filter((h) => h.type !== 'requested' || h === req),
    };
  }, { role: 'expert', write: false }),

  expertCasePhoto: (id) => call(async (db) => {
    const c = db.cases.find((x) => x.id === id);
    if (!c || c.review.status !== 'requested') throw new ApiError('not_shared', 403);
    const last = c.photos[c.photos.length - 1];
    return last ? getImage(last.id) : null;
  }, { role: 'expert', write: false, delay: 80 }),

  expertRespond: (id, { kind, text }) => call(async (db, user) => {
    const c = db.cases.find((x) => x.id === id);
    if (!c) throw new ApiError('not_found', 404);
    if (c.review.status !== 'requested') throw new ApiError('review_closed', 409); // recorded once
    const t = String(text || '').trim();
    if (t.length < 10 || t.length > 2000) throw new ApiError('validation', 422, { fields: { text: 'validation.textLength' } });
    if (kind === 'another_photo') {
      c.review.status = 'another_photo_requested';
      c.review.history.push({ type: 'another_photo', at: clock.now(), by: user.displayName, text: t });
    } else {
      c.review.status = 'reviewed';
      c.review.history.push({ type: 'response', at: clock.now(), by: user.displayName, text: t });
    }
    return { ok: true };
  }, { role: 'expert' }),

  // ---------------- swap (FR-12 preview) ----------------
  listListings: ({ cityId, q } = {}) => call(async (db, user) => {
    if (!getDemo().swapEnabled) throw new ApiError('feature_off', 503);
    const blocked = new Set(db.blocks.filter((b) => b.by === user.id).map((b) => b.userId));
    const blockedMe = new Set(db.blocks.filter((b) => b.userId === user.id).map((b) => b.by));
    const query = String(q || '').trim().toLocaleLowerCase('tr');
    return db.listings
      .filter((l) => l.status === 'open' && l.ownerId !== user.id && !blocked.has(l.ownerId) && !blockedMe.has(l.ownerId))
      .filter((l) => !cityId || l.cityId === cityId)
      .filter((l) => !query || `${l.title} ${l.speciesText}`.toLocaleLowerCase('tr').includes(query))
      .sort((a, b) => b.createdAt - a.createdAt)
      .map((l) => ({ ...l, ownerName: db.users.find((u) => u.id === l.ownerId)?.displayName || '—', hasPhoto: !!l.photoId, photoId: undefined }));
  }, { role: 'owner', write: false }),

  myListings: () => call(async (db, user) => db.listings.filter((l) => l.ownerId === user.id).sort((a, b) => b.createdAt - a.createdAt).map((l) => ({
    ...l, hasPhoto: !!l.photoId, photoId: undefined,
    pendingCount: db.requests.filter((r) => r.listingId === l.id && r.status === 'pending').length,
  })), { role: 'owner', write: false }),

  getListing: (id) => call(async (db, user) => {
    if (!getDemo().swapEnabled) throw new ApiError('feature_off', 503);
    const l = db.listings.find((x) => x.id === id);
    if (!l) throw new ApiError('not_found', 404);
    const isOwner = l.ownerId === user.id;
    const blocked = db.blocks.some((b) => (b.by === user.id && b.userId === l.ownerId) || (b.by === l.ownerId && b.userId === user.id));
    if (!isOwner && (blocked || l.status !== 'open') && !db.requests.some((r) => r.listingId === id && r.requesterId === user.id)) {
      throw new ApiError('not_found', 404);
    }
    const nameOf = (uid) => db.users.find((u) => u.id === uid)?.displayName || '—';
    const requests = isOwner
      ? db.requests.filter((r) => r.listingId === id).map((r) => ({ ...r, requesterName: nameOf(r.requesterId) }))
      : db.requests.filter((r) => r.listingId === id && r.requesterId === user.id).map((r) => ({ ...r, requesterName: nameOf(r.requesterId) }));
    return { ...l, hasPhoto: !!l.photoId, photoId: undefined, ownerName: nameOf(l.ownerId), isOwner, requests };
  }, { role: 'owner', write: false }),

  getListingPhoto: (id) => call(async (db) => {
    const l = db.listings.find((x) => x.id === id);
    return l?.photoId ? getImage(l.photoId) : null;
  }, { role: 'owner', write: false, delay: 60 }),

  createListing: (data) => call(async (db, user, ctx) => {
    if (!getDemo().swapEnabled) throw new ApiError('feature_off', 503);
    const fields = {};
    const title = String(data.title || '').trim();
    const description = String(data.description || '').trim();
    const speciesText = String(data.speciesText || '').trim();
    if (title.length < 3 || title.length > 60) fields.title = 'validation.titleLength';
    if (!speciesText) fields.speciesText = 'validation.required';
    if (!cityById(data.cityId)) fields.cityId = 'validation.required';
    const qty = String(data.quantity ?? '').trim();
    if (!/^\d+$/.test(qty) || Number(qty) < 1 || Number(qty) > 999) fields.quantity = 'validation.quantity';
    if (description.length > 500) fields.description = 'validation.max500';
    [['title', title], ['description', description], ['speciesText', speciesText]].forEach(([k, v]) => {
      const prob = swapTextProblem(v);
      if (prob && !fields[k]) fields[k] = prob;
    });
    if (Object.keys(fields).length) throw new ApiError('validation', 422, { fields });
    const photoId = data.photo ? ctx.saveImage((await serverImage(data.photo)).dataUrl) : null;
    const l = {
      id: shortId('l'), ownerId: user.id, title, speciesText, kind: ['seedling', 'seed', 'cutting'].includes(data.kind) ? data.kind : 'seedling',
      quantity: Number(qty), description, cityId: data.cityId, photoId, status: 'open', createdAt: clock.now(),
    };
    db.listings.push(l);
    return { ...l, hasPhoto: !!photoId, photoId: undefined };
  }, { role: 'owner' }),

  closeListing: (id) => call(async (db, user) => {
    const l = db.listings.find((x) => x.id === id && x.ownerId === user.id);
    if (!l) throw new ApiError('not_found', 404);
    l.status = 'closed';
    db.requests.filter((r) => r.listingId === id && r.status === 'pending').forEach((r) => { r.status = 'declined'; });
    return { ok: true };
  }, { role: 'owner' }),

  requestSwap: (listingId, { message }) => call(async (db, user) => {
    const l = db.listings.find((x) => x.id === listingId);
    if (!l || l.status !== 'open') throw new ApiError('listing_closed', 409);
    if (l.ownerId === user.id) throw new ApiError('forbidden', 403);
    if (db.blocks.some((b) => (b.by === l.ownerId && b.userId === user.id) || (b.by === user.id && b.userId === l.ownerId))) throw new ApiError('blocked', 403);
    const existing = db.requests.find((r) => r.listingId === listingId && r.requesterId === user.id && (r.status === 'pending' || r.status === 'accepted'));
    if (existing) return existing; // only one active request per listing and user
    const text = String(message || '').trim();
    const prob = swapTextProblem(text);
    if (prob) throw new ApiError('validation', 422, { fields: { message: prob } });
    const r = { id: shortId('r'), listingId, requesterId: user.id, status: 'pending', createdAt: clock.now() };
    db.requests.push(r);
    if (text) db.messages.push({ id: shortId('m'), requestId: r.id, senderId: user.id, text: text.slice(0, 500), at: clock.now() });
    return r;
  }, { role: 'owner' }),

  withdrawRequest: (requestId) => call(async (db, user) => {
    const r = db.requests.find((x) => x.id === requestId && x.requesterId === user.id);
    if (!r || r.status !== 'pending') throw new ApiError('not_found', 404);
    r.status = 'withdrawn';
    return r;
  }, { role: 'owner' }),

  acceptRequest: (requestId) => call(async (db, user) => {
    const r = db.requests.find((x) => x.id === requestId);
    const l = r && db.listings.find((x) => x.id === r.listingId);
    if (!r || !l || l.ownerId !== user.id) throw new ApiError('not_found', 404);
    if (l.status !== 'open' || r.status !== 'pending') throw new ApiError('listing_closed', 409);
    r.status = 'accepted';
    l.status = 'closed'; // one accepted request closes the listing for others
    l.acceptedRequestId = r.id;
    db.requests.filter((x) => x.listingId === l.id && x.id !== r.id && x.status === 'pending').forEach((x) => { x.status = 'declined'; });
    return r;
  }, { role: 'owner' }),

  myRequests: () => call(async (db, user) => db.requests.filter((r) => r.requesterId === user.id).sort((a, b) => b.createdAt - a.createdAt).map((r) => {
    const l = db.listings.find((x) => x.id === r.listingId);
    return { ...r, listingTitle: l?.title || '—', cityId: l?.cityId, ownerName: db.users.find((u) => u.id === l?.ownerId)?.displayName || '—' };
  }), { role: 'owner', write: false }),

  listMessages: (requestId) => call(async (db, user) => {
    const r = db.requests.find((x) => x.id === requestId);
    const l = r && db.listings.find((x) => x.id === r.listingId);
    if (!r || !l || (r.requesterId !== user.id && l.ownerId !== user.id)) throw new ApiError('not_found', 404);
    const nameOf = (uid) => db.users.find((u) => u.id === uid)?.displayName || '—';
    return db.messages.filter((m) => m.requestId === requestId).sort((a, b) => a.at - b.at).map((m) => ({ ...m, mine: m.senderId === user.id, senderName: nameOf(m.senderId) }));
  }, { role: 'owner', write: false, delay: 150 }),

  sendMessage: (requestId, { text }) => call(async (db, user) => {
    const r = db.requests.find((x) => x.id === requestId);
    const l = r && db.listings.find((x) => x.id === r.listingId);
    if (!r || !l || (r.requesterId !== user.id && l.ownerId !== user.id)) throw new ApiError('not_found', 404);
    if (!['pending', 'accepted'].includes(r.status)) throw new ApiError('conversation_closed', 409);
    const other = r.requesterId === user.id ? l.ownerId : r.requesterId;
    if (db.blocks.some((b) => (b.by === other && b.userId === user.id) || (b.by === user.id && b.userId === other))) throw new ApiError('blocked', 403);
    const t = String(text || '').trim();
    if (!t || t.length > 500) throw new ApiError('validation', 422, { fields: { text: 'validation.message' } });
    const prob = swapTextProblem(t);
    if (prob) throw new ApiError('validation', 422, { fields: { text: prob } });
    const m = { id: shortId('m'), requestId, senderId: user.id, text: t, at: clock.now() };
    db.messages.push(m);
    return { ...m, mine: true, senderName: user.displayName };
  }, { role: 'owner', delay: 150 }),

  report: ({ targetType, targetId, reason }) => call(async (db, user) => {
    // Moderation workflow is SIMULATED: the report is only stored.
    db.reports.push({ id: shortId('rep'), by: user.id, targetType, targetId, reason, at: clock.now() });
    return { ok: true };
  }, { role: 'owner' }),

  block: (userIdOrListingId) => call(async (db, user) => {
    let target = userIdOrListingId;
    const l = db.listings.find((x) => x.id === userIdOrListingId);
    if (l) target = l.ownerId;
    const r = db.requests.find((x) => x.id === userIdOrListingId);
    if (r) target = r.requesterId === user.id ? db.listings.find((x) => x.id === r.listingId)?.ownerId : r.requesterId;
    if (!target || target === user.id) throw new ApiError('validation', 422);
    if (!db.blocks.some((b) => b.by === user.id && b.userId === target)) db.blocks.push({ by: user.id, userId: target, at: clock.now() });
    return { ok: true };
  }, { role: 'owner' }),

  unblock: (userId) => call(async (db, user) => {
    db.blocks = db.blocks.filter((b) => !(b.by === user.id && b.userId === userId));
    return { ok: true };
  }, { role: 'owner' }),

  listBlocked: () => call(async (db, user) => db.blocks.filter((b) => b.by === user.id).map((b) => ({
    userId: b.userId, name: db.users.find((u) => u.id === b.userId)?.displayName || '—', at: b.at,
  })), { role: 'owner', write: false }),

  // ---------------- demo controls (mock only) ----------------
  demo: {
    accounts: DEMO_ACCOUNTS,
    get: getDemo,
    set: setDemo,
    async info() {
      const db = readDb();
      return { purgeQueue: db?.purgeQueue?.length || 0, clockOffsetH: Math.round(clock.getOffset() / H) };
    },
    advanceClock(hours) {
      clock.setOffset(clock.getOffset() + hours * H);
      emit('clock');
    },
    resetClock() {
      clock.setOffset(0);
      emit('clock');
    },
    expireSession() {
      const db = readDb();
      const t = tokenStore.get();
      if (db && t && db.sessions[t]) {
        db.sessions[t].exp = 0;
        writeDb(db);
      }
    },
    resetAll() {
      wipeAll();
      clock.setOffset(0);
    },
  },
};
