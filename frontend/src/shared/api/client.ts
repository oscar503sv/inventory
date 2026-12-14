import type { ZodType } from 'zod';

import { ApiError } from './api-error';
import { problemDetailsSchema } from './problem-details';
import type { ProblemDetails } from './problem-details';

const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL ?? '').replace(/\/+$/, '');
const REQUEST_TIMEOUT_MS = 15_000;

let accessToken: string | null = null;

/** Access token lives in memory only; refresh tokens stay in httpOnly cookies. */
export const accessTokenStore = {
  get(): string | null {
    return accessToken;
  },
  set(token: string): void {
    accessToken = token;
  },
  clear(): void {
    accessToken = null;
  },
};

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

async function send(path: string, options: RequestOptions): Promise<Response> {
  const headers = new Headers({
    Accept: 'application/json',
    'X-Requested-With': 'XMLHttpRequest',
  });

  if (options.body !== undefined) headers.set('Content-Type', 'application/json');
  const token = accessTokenStore.get();
  if (token) headers.set('Authorization', `Bearer ${token}`);

  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      method: options.method ?? 'GET',
      headers,
      credentials: 'include',
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
      signal: options.signal ?? AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
  } catch (cause) {
    if (options.signal?.aborted) throw cause;
    throw new ApiError('network', null, null, { cause });
  }

  if (!response.ok) {
    throw new ApiError('http', response.status, await readProblem(response));
  }

  return response;
}

export async function apiRequest<T>(
  path: string,
  schema: ZodType<T>,
  options: RequestOptions = {},
): Promise<T> {
  const response = await send(path, options);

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

  return parsed.data;
}

export async function apiRequestEmpty(path: string, options: RequestOptions = {}): Promise<void> {
  await send(path, options);
}
