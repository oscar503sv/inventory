import type { ZodType } from 'zod';

import { ApiError } from './api-error';
import { problemDetailsSchema } from './problem-details';
import type { ProblemDetails } from './problem-details';
import { accessTokenResponseSchema } from './schemas';

const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL ?? '').replace(/\/+$/, '');
const REQUEST_TIMEOUT_MS = 15_000;
const REFRESH_LOCK = 'inventory.auth.refresh';

export const AUTH_LOGIN_PATH = '/api/v1/auth/login';
export const AUTH_REFRESH_PATH = '/api/v1/auth/refresh';
export const AUTH_LOGOUT_PATH = '/api/v1/auth/logout';

let accessToken: string | null = null;
let sessionUserId: string | null = null;
let sessionVersion = 0;
let pendingRefresh: { version: number; promise: Promise<void> } | undefined;
const expiryListeners = new Set<(error: unknown) => void>();

/** Access token lives in memory only; refresh tokens stay in httpOnly cookies. */
export const accessTokenStore = {
  get(): string | null {
    return accessToken;
  },
  set(token: string, userId: string | null = null): void {
    sessionVersion++;
    accessToken = token;
    sessionUserId = userId;
  },
  clear(): void {
    sessionVersion++;
    accessToken = null;
    sessionUserId = null;
  },
};

export function onSessionExpired(listener: (error: unknown) => void): () => void {
  expiryListeners.add(listener);
  return () => {
    expiryListeners.delete(listener);
  };
}

export function refreshAccessToken(): Promise<void> {
  const version = sessionVersion;
  if (pendingRefresh?.version === version) return pendingRefresh.promise;

  const hadSession = accessToken !== null;
  const refresh = () => {
    if (sessionVersion !== version) throw new DOMException('Session changed', 'AbortError');
    return apiRequest(AUTH_REFRESH_PATH, accessTokenResponseSchema, { method: 'POST' });
  };
  // The server revokes a session when a rotated cookie is reused across tabs.
  const result = navigator.locks
    ? Promise.resolve(navigator.locks.request(REFRESH_LOCK, refresh))
    : refresh();
  const promise = result
    .then(({ accessToken: refreshedToken, userId }) => {
      if (sessionVersion !== version) return;
      if (sessionUserId && sessionUserId !== userId)
        throw new ApiError('invalid-response', 200, null);

      accessToken = refreshedToken;
      sessionUserId = userId;
    })
    .catch((error: unknown) => {
      if (sessionVersion === version && hadSession) {
        accessTokenStore.clear();
        expiryListeners.forEach((listener) => listener(error));
      }
      throw error;
    })
    .finally(() => {
      if (pendingRefresh?.version === version) pendingRefresh = undefined;
    });

  pendingRefresh = { version, promise };
  return promise;
}

export interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  body?: unknown;
  signal?: AbortSignal;
}

async function readProblem(response: Response): Promise<ProblemDetails | null> {
  const contentType = response.headers.get('content-type') ?? '';
  if (!contentType.includes('json')) return null;

  const payload: unknown = await response.json().catch(() => null);
  const parsed = problemDetailsSchema.safeParse(payload);
  return parsed.success ? parsed.data : null;
}

function retryAfterSeconds(response: Response): number | null {
  const value = response.headers.get('Retry-After')?.trim();
  if (response.status !== 429 || !value) return null;

  const seconds = /^\d+$/.test(value) ? Number(value) : (Date.parse(value) - Date.now()) / 1000;
  return Number.isFinite(seconds) ? Math.max(0, Math.ceil(seconds)) : null;
}

async function send(
  path: string,
  options: RequestOptions,
  token: string | null,
): Promise<Response> {
  const headers = new Headers({
    Accept: 'application/json',
    'X-Requested-With': 'XMLHttpRequest',
  });

  if (options.body !== undefined) headers.set('Content-Type', 'application/json');
  if (token) headers.set('Authorization', `Bearer ${token}`);

  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      method: options.method ?? 'GET',
      headers,
      credentials: 'include',
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
      signal: AbortSignal.any([
        AbortSignal.timeout(REQUEST_TIMEOUT_MS),
        ...(options.signal ? [options.signal] : []),
      ]),
    });
  } catch (cause) {
    if (options.signal?.aborted) throw cause;
    throw new ApiError('network', null, null, { cause });
  }

  if (!response.ok) {
    throw new ApiError('http', response.status, await readProblem(response), {
      retryAfterSeconds: retryAfterSeconds(response),
    });
  }

  return response;
}

async function request(path: string, options: RequestOptions): Promise<Response> {
  const token = path === AUTH_LOGIN_PATH || path === AUTH_REFRESH_PATH ? null : accessToken;
  const version = sessionVersion;

  try {
    return await send(path, options, token);
  } catch (error) {
    if (
      !(error instanceof ApiError) ||
      error.status !== 401 ||
      !token ||
      version !== sessionVersion
    ) {
      throw error;
    }

    // A delayed 401 can arrive after another request has already rotated this token.
    if (token === accessToken) await refreshAccessToken();
    options.signal?.throwIfAborted();
    if (version !== sessionVersion || !accessToken) throw error;
    return send(path, options, accessToken);
  }
}

export async function apiRequest<T>(
  path: string,
  schema: ZodType<T>,
  options: RequestOptions = {},
): Promise<T> {
  return (await apiRequestWithStatus(path, schema, options)).data;
}

export async function apiRequestWithStatus<T>(
  path: string,
  schema: ZodType<T>,
  options: RequestOptions = {},
): Promise<{ data: T; status: number }> {
  const response = await request(path, options);

  let payload: unknown;
  try {
    payload = await response.json();
  } catch (cause) {
    throw new ApiError('invalid-response', response.status, null, { cause });
  }

  const parsed = schema.safeParse(payload);
  if (!parsed.success) {
    throw new ApiError('invalid-response', response.status, null, { cause: parsed.error });
  }

  return { data: parsed.data, status: response.status };
}

export async function apiRequestEmpty(path: string, options: RequestOptions = {}): Promise<void> {
  await request(path, options);
}
