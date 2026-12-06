// The only data-access entry point. Pages import `api` from here.
// VITE_USE_MOCK=false switches every call to the real FastAPI backend.

import { mockApi } from './mock/mockApi';
import { httpApi } from './http';

export const USE_MOCK = import.meta.env.VITE_USE_MOCK !== 'false';
export const api = USE_MOCK ? mockApi : httpApi;
export { tokenStore } from './mock/store';
export { ApiError } from './errors';
export { on as onApiEvent } from './events';
