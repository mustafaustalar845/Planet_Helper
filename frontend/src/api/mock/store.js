// Storage for the in-browser demo backend (VITE_USE_MOCK != 'false').
// Everything lives in localStorage under "lg_" keys. Photos are stored under
// their own keys and are only reachable through API calls that check access.

import { ApiError } from '../errors';
import { emit } from '../events';

const DB_KEY = 'lg_db_v3';
const DEMO_KEY = 'lg_demo_v3';
const IMG_PREFIX = 'lg_img_';
export const TOKEN_KEY = 'lg_token';

export const DEMO_DEFAULTS = {
  weatherMode: 'normal',     // normal | frost | heat | both | slow | error
  modelMode: 'off',          // off (default, NFR-07) | test (simulation)
  modelResult: 'adequate',   // adequate | inadequate (only in test mode)
  imageQuality: 'auto',      // auto | unusable
  expertEnabled: true,       // FR-10/11 conditional feature
  swapEnabled: true,         // FR-12 later-release preview
  offline: false,            // simulate a lost connection
  dropNext: false,           // perform the next write but lose its response
};

export function getDemo() {
  try {
    return { ...DEMO_DEFAULTS, ...JSON.parse(localStorage.getItem(DEMO_KEY) || '{}') };
  } catch {
    return { ...DEMO_DEFAULTS };
  }
}

export function setDemo(patch) {
  const next = { ...getDemo(), ...patch };
  try {
    localStorage.setItem(DEMO_KEY, JSON.stringify(next));
  } catch {
    /* ignore */
  }
  emit('demo', next);
  return next;
}

export function readDb() {
  try {
    const raw = localStorage.getItem(DB_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function writeDb(db) {
  try {
    localStorage.setItem(DB_KEY, JSON.stringify(db));
  } catch {
    throw new ApiError('storage_full', 507);
  }
}

export function putImage(id, dataUrl) {
  try {
    localStorage.setItem(IMG_PREFIX + id, dataUrl);
  } catch {
    throw new ApiError('storage_full', 507);
  }
}

export function getImage(id) {
  return localStorage.getItem(IMG_PREFIX + id);
}

export function removeImage(id) {
  localStorage.removeItem(IMG_PREFIX + id);
}

export function wipeAll() {
  Object.keys(localStorage)
    .filter((k) => k.startsWith('lg_') && k !== 'lg_lang' && k !== 'lg_theme')
    .forEach((k) => localStorage.removeItem(k));
}

export const tokenStore = {
  get: () => {
    try {
      return localStorage.getItem(TOKEN_KEY);
    } catch {
      return null;
    }
  },
  set: (t) => localStorage.setItem(TOKEN_KEY, t),
  clear: () => localStorage.removeItem(TOKEN_KEY),
};
