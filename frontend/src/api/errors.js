// Every API error has a stable `code` that the UI translates (errors.<code>).
export class ApiError extends Error {
  constructor(code, status = 400, extra = {}) {
    super(code);
    this.code = code;
    this.status = status;
    Object.assign(this, extra);
  }
}

export const isNetworkError = (e) => e?.code === 'network';
