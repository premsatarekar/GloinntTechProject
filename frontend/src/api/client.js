import axios from 'axios';
import { MESSAGES } from '../constants/messages';
import { session } from './session';

/** Every failed request becomes this one error type. */
export class ApiError extends Error {
  constructor({ code, message, details = null, status = 0 }) {
    super(message);
    this.code = code;
    this.details = details;
    this.status = status;
  }
}

const client = axios.create({ baseURL: '/api', timeout: 20000 });

client.interceptors.request.use((config) => {
  const token = session.getToken();
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

client.interceptors.response.use(
  (response) => response,
  (error) => {
    if (axios.isCancel(error)) return Promise.reject(error);

    const { response } = error;
    const serverError = response?.data?.error;
    // The Vite proxy answers with an empty 5xx when the backend is not running.
    if (!serverError) return Promise.reject(new ApiError({ code: 'NETWORK_ERROR', message: MESSAGES.networkError }));

    if (['UNAUTHENTICATED', 'SESSION_EXPIRED'].includes(serverError.code)) session.expire();
    return Promise.reject(new ApiError({ ...serverError, status: response.status }));
  },
);

/** Removes empty filters, so the URL has only real values. */
const clean = (params = {}) =>
  Object.fromEntries(Object.entries(params).filter(([, value]) => value !== undefined && value !== null && value !== ''));

const dataOf = (response) => response.data.data;

export const http = {
  /** For lists: returns { rows, meta }. `signal` cancels outdated searches. */
  list: async (url, params, signal) => {
    const { data } = await client.get(url, { params: clean(params), signal });
    return { rows: data.data, meta: data.meta };
  },
  get: (url, params, signal) => client.get(url, { params: clean(params), signal }).then(dataOf),
  post: (url, body) => client.post(url, body).then(dataOf),
  put: (url, body) => client.put(url, body).then(dataOf),
  patch: (url, body) => client.patch(url, body).then(dataOf),
  delete: (url) => client.delete(url).then(() => null),
  /** For approve and submit: the server runs the same key only once. */
  postOnce: (url, body, idempotencyKey) =>
    client.post(url, body, { headers: { 'Idempotency-Key': idempotencyKey } }).then(dataOf),
};
