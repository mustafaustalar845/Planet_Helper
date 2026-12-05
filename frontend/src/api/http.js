// Real backend client (VITE_USE_MOCK=false). Same method names as mockApi.
// Endpoints are listed in docs/frontend/api-contract.md. No API keys live in
// the frontend: the weather provider key stays on the server (NFR-02).

import { ApiError } from './errors';
import { emit } from './events';
import { tokenStore } from './mock/store';

const BASE = (import.meta.env.VITE_API_URL || 'http://localhost:8000/api').replace(/\/$/, '');
const TIMEOUT_MS = 15000;

function toError(status, data, headers) {
  const detail = data?.detail;
  const code = data?.code || (typeof detail === 'object' && detail?.code) || ({
    400: 'bad_request', 401: 'session_expired', 403: 'forbidden', 404: 'not_found',
    409: 'conflict', 413: 'invalid_file', 415: 'invalid_file', 422: 'validation', 429: 'too_many_attempts',
  }[status] || 'server_error');
  const fields = data?.fields || (typeof detail === 'object' ? detail?.fields : undefined);
  const retryAfter = Number(headers?.get?.('Retry-After')) || data?.retryAfter;
  return new ApiError(code, status, { fields, retryAfter, reason: data?.reason });
}

async function request(path, { method = 'GET', body, form, headers = {}, blob = false, auth = true } = {}) {
  const h = { ...headers };
  const token = tokenStore.get();
  if (auth && token) h.Authorization = `Bearer ${token}`;
  let payload;
  if (form) payload = form;
  else if (body !== undefined) {
    h['Content-Type'] = 'application/json';
    payload = JSON.stringify(body);
  }
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  let res;
  try {
    res = await fetch(BASE + path, { method, headers: h, body: payload, signal: ctrl.signal, credentials: 'omit' });
  } catch {
    throw new ApiError('network', 0);
  } finally {
    clearTimeout(timer);
  }
  if (res.status === 401 && auth && token) {
    tokenStore.clear();
    emit('unauthorized');
  }
  if (!res.ok) {
    const data = await res.json().catch(() => null);
    throw toError(res.status, data, res.headers);
  }
  if (res.status === 204) return null;
  if (blob) return URL.createObjectURL(await res.blob());
  return res.json();
}

/** Multipart upload with progress (fetch has no upload progress). */
function upload(path, form, { idempotencyKey, onProgress } = {}) {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', BASE + path);
    const token = tokenStore.get();
    if (token) xhr.setRequestHeader('Authorization', `Bearer ${token}`);
    if (idempotencyKey) xhr.setRequestHeader('Idempotency-Key', idempotencyKey);
    xhr.timeout = 60000;
    xhr.upload.onprogress = (e) => e.lengthComputable && onProgress && onProgress(e.loaded / e.total);
    xhr.onerror = () => reject(new ApiError('network', 0));
    xhr.ontimeout = () => reject(new ApiError('network', 0));
    xhr.onload = () => {
      let data = null;
      try {
        data = JSON.parse(xhr.responseText);
      } catch {
        /* empty body */
      }
      if (xhr.status === 401 && token) {
        tokenStore.clear();
        emit('unauthorized');
      }
      if (xhr.status >= 200 && xhr.status < 300) resolve(data);
      else reject(toError(xhr.status, data, { get: (k) => xhr.getResponseHeader(k) }));
    };
    xhr.send(form);
  });
}

function formOf(obj) {
  const f = new FormData();
  Object.entries(obj).forEach(([k, v]) => {
    if (v === undefined || v === null) return;
    if (v instanceof Blob) f.append(k, v, 'photo.jpg');
    else f.append(k, typeof v === 'object' ? JSON.stringify(v) : String(v));
  });
  return f;
}

// Form values arrive as strings; the API takes numbers and null for empty optional fields.
const intOrNull = (v) => (v === '' || v === null || v === undefined ? null : Number(v));
function plantBody(d) {
  return {
    name: String(d.name || '').trim(),
    speciesId: d.speciesId,
    location: d.location,
    wateringIntervalDays: Number(d.wateringIntervalDays),
    intervalSource: d.intervalSource,
    fertilizeEveryDays: intOrNull(d.fertilizeEveryDays),
    repotEveryMonths: intOrNull(d.repotEveryMonths),
    note: String(d.note || '').trim(),
  };
}
function listingBody(d) {
  return {
    title: String(d.title || '').trim(),
    kind: d.kind,
    speciesText: String(d.speciesText || '').trim(),
    quantity: Number(d.quantity),
    cityId: d.cityId,
    description: String(d.description || '').trim(),
  };
}

const q = (params) => {
  const s = new URLSearchParams(Object.entries(params).filter(([, v]) => v !== undefined && v !== null && v !== ''));
  const str = s.toString();
  return str ? `?${str}` : '';
};

export const httpApi = {
  isMock: false,

  register: (d) => request('/auth/register', { method: 'POST', body: d, auth: false }),
  login: (d) => request('/auth/login', { method: 'POST', body: d, auth: false }),
  logout: () => request('/auth/logout', { method: 'POST' }),
  me: () => request('/auth/me'),
  changePassword: (d) => request('/auth/password/change', { method: 'POST', body: d }),
  deleteAccount: (d) => request('/auth/me', { method: 'DELETE', body: d }),
  updateProfile: (d) => request('/auth/me', { method: 'PATCH', body: d }),

  listPlants: () => request('/plants'),
  getPlant: (id) => request(`/plants/${id}`),
  createPlant: async ({ photo, ...d }) => {
    const p = await request('/plants', { method: 'POST', body: plantBody(d) });
    if (photo) await upload(`/plants/${p.id}/photo`, formOf({ image: photo }));
    return photo ? request(`/plants/${p.id}`) : p;
  },
  updatePlant: async (id, { photo, removePhoto, ...d }) => {
    const p = await request(`/plants/${id}`, { method: 'PATCH', body: plantBody(d) });
    if (photo) await upload(`/plants/${id}/photo`, formOf({ image: photo }));
    else if (removePhoto) await request(`/plants/${id}/photo`, { method: 'DELETE' });
    return photo || removePhoto ? request(`/plants/${id}`) : p;
  },
  archivePlant: (id) => request(`/plants/${id}/archive`, { method: 'POST' }),
  restorePlant: (id) => request(`/plants/${id}/restore`, { method: 'POST' }),
  getPlantPhoto: (id) => request(`/plants/${id}/photo`, { blob: true }).catch((e) => (e.status === 404 ? null : Promise.reject(e))),

  listCareEvents: (plantId) => request(`/plants/${plantId}/care-events`),
  logCare: (plantId, { type, idempotencyKey }) => request(`/plants/${plantId}/care-events`, {
    method: 'POST', body: { type }, headers: { 'Idempotency-Key': idempotencyKey },
  }),

  getWeather: ({ refresh = false } = {}) => request(`/weather/advisories${q({ refresh: refresh ? 1 : undefined })}`),

  listCases: () => request('/cases'),
  getCase: (id) => request(`/cases/${id}`),
  getCasePhoto: (id) => request(`/cases/${id}/photo`, { blob: true }),
  createCase: ({ plantId, file, submissionKey, onProgress }) => upload('/cases', formOf({ plant_id: plantId, image: file }), { idempotencyKey: submissionKey, onProgress }),
  replaceCasePhoto: (id, { file, submissionKey, onProgress }) => upload(`/cases/${id}/photos`, formOf({ image: file }), { idempotencyKey: submissionKey, onProgress }),
  deleteCase: (id) => request(`/cases/${id}`, { method: 'DELETE' }),
  requestReview: (id, d) => request(`/cases/${id}/review-request`, { method: 'POST', body: d }),

  expertQueue: () => request('/expert/queue'),
  expertCase: (id) => request(`/expert/cases/${id}`),
  expertCasePhoto: (id) => request(`/expert/cases/${id}/photo`, { blob: true }),
  expertRespond: (id, d) => request(`/expert/cases/${id}/response`, { method: 'POST', body: d }),

  listListings: (p = {}) => request(`/swap/listings${q({ city: p.cityId, q: p.q })}`),
  myListings: () => request('/swap/listings/mine'),
  getListing: (id) => request(`/swap/listings/${id}`),
  getListingPhoto: (id) => request(`/swap/listings/${id}/photo`, { blob: true }).catch(() => null),
  createListing: async ({ photo, ...d }) => {
    const l = await request('/swap/listings', { method: 'POST', body: listingBody(d) });
    if (photo) await upload(`/swap/listings/${l.id}/photo`, formOf({ image: photo }));
    return l;
  },
  closeListing: (id) => request(`/swap/listings/${id}/close`, { method: 'POST' }),
  requestSwap: (id) => request(`/swap/listings/${id}/requests`, { method: 'POST' }),
  withdrawRequest: (id) => request(`/swap/requests/${id}/withdraw`, { method: 'POST' }),
  acceptRequest: (id) => request(`/swap/requests/${id}/accept`, { method: 'POST' }),
  myRequests: () => request('/swap/requests/mine'),

  demo: null,
};
