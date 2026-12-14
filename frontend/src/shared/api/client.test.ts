import { afterEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';

import i18n from '@/app/i18n';

import { ApiError } from './api-error';
import { accessTokenStore, apiRequest, apiRequestEmpty } from './client';
import { resolveApiErrorMessageKey } from './error-messages';

const fetchMock = vi.fn<typeof fetch>();
const USER_ID = '4f1e5d64-3ea5-4e1f-9d3f-9b2f7b1c0a11';

function jsonResponse(body: unknown, status: number, contentType = 'application/json'): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': contentType },
  });
}

function capturedRequest(): { url: string; init: RequestInit } {
  const call = fetchMock.mock.calls[0];
  if (!call) throw new Error('fetch was not called');
  return { url: String(call[0]), init: call[1] ?? {} };
}

afterEach(() => {
  fetchMock.mockReset();
  vi.unstubAllGlobals();
  accessTokenStore.clear();
});

describe('apiRequest', () => {
  it('turns an RFC 7807 response into an ApiError without exposing backend text', async () => {
    vi.stubGlobal('fetch', fetchMock);
    fetchMock.mockResolvedValue(
      jsonResponse(
        {
          type: 'https://inventory/errors/conflict',
          title: 'Conflict',
          status: 409,
          detail: 'Idempotency key already used.',
          correlationId: 'corr-1',
        },
        409,
        'application/problem+json',
      ),
    );

    const error = await apiRequest('/api/v1/inventory/movements', z.object({})).catch(
      (cause: unknown) => cause,
    );

    expect(error).toBeInstanceOf(ApiError);
    if (!(error instanceof ApiError)) throw new Error('Expected an ApiError');

    expect(error.kind).toBe('http');
    expect(error.status).toBe(409);
    expect(error.problem?.correlationId).toBe('corr-1');
    expect(error.problem?.detail).toBe('Idempotency key already used.');
    expect(error.message).not.toContain('Idempotency key already used.');

    const key = resolveApiErrorMessageKey(error);
    expect(key).toBe('errors.status.conflict');
    expect(i18n.t(key)).toContain('conflicto');

    await i18n.changeLanguage('en');
    expect(i18n.t(key)).toContain('conflicts');
  });

  it('validates successful responses and sends the API headers plus bearer token', async () => {
    vi.stubGlobal('fetch', fetchMock);
    accessTokenStore.set('access-token');
    fetchMock.mockResolvedValue(
      jsonResponse(
        {
          id: '4f1e5d64-3ea5-4e1f-9d3f-9b2f7b1c0a11',
          email: 'user@example.com',
          userName: 'user',
          fullName: 'User Name',
          permissions: ['inventory.read'],
          hasAllWarehousesAccess: false,
          warehouseIds: [],
        },
        200,
      ),
    );

    const schema = z.object({
      id: z.uuid(),
      permissions: z.array(z.string()),
    });

    const result = await apiRequest('/api/v1/users/me', schema);

    expect(result.id).toBe('4f1e5d64-3ea5-4e1f-9d3f-9b2f7b1c0a11');
    expect(result.permissions).toEqual(['inventory.read']);

    const { url, init } = capturedRequest();
    expect(url).toBe('/api/v1/users/me');
    expect(init.credentials).toBe('include');
    const headers = new Headers(init.headers);
    expect(headers.get('X-Requested-With')).toBe('XMLHttpRequest');
    expect(headers.get('Authorization')).toBe('Bearer access-token');
  });

  it('flags responses that do not match the schema', async () => {
    vi.stubGlobal('fetch', fetchMock);
    fetchMock.mockResolvedValue(jsonResponse({ unexpected: true }, 200));

    const error = await apiRequest('/api/v1/users/me', z.object({ id: z.uuid() })).catch(
      (cause: unknown) => cause,
    );

    expect(error).toBeInstanceOf(ApiError);
    if (!(error instanceof ApiError)) throw new Error('Expected an ApiError');
    expect(error.kind).toBe('invalid-response');
    expect(resolveApiErrorMessageKey(error)).toBe('errors.invalidResponse');
  });

  it('maps network failures to the network message', async () => {
    vi.stubGlobal('fetch', fetchMock);
    fetchMock.mockRejectedValue(new TypeError('Failed to fetch'));

    const error = await apiRequest('/api/v1/users/me', z.object({})).catch(
      (cause: unknown) => cause,
    );

    expect(error).toBeInstanceOf(ApiError);
    if (!(error instanceof ApiError)) throw new Error('Expected an ApiError');
    expect(error.kind).toBe('network');
    expect(resolveApiErrorMessageKey(error)).toBe('errors.network');
  });
});

describe('authenticated request retry', () => {
  it('shares one refresh between concurrent 401s and reuses it for a delayed 401', async () => {
    vi.stubGlobal('fetch', fetchMock);
    accessTokenStore.set('expired');
    let releaseSlowResponse = () => {};
    const slowResponse = new Promise<void>((resolve) => {
      releaseSlowResponse = resolve;
    });

    fetchMock.mockImplementation(async (url, init) => {
      const path = String(url);
      const authorization = new Headers(init?.headers).get('Authorization');
      if (path.endsWith('/auth/refresh'))
        return Response.json({ accessToken: 'renewed', userId: USER_ID });
      if (authorization === 'Bearer renewed') return Response.json(path);
      expect(authorization).toBe('Bearer expired');
      if (path.endsWith('/slow')) await slowResponse;
      return new Response(null, { status: 401 });
    });

    const slow = apiRequest('/slow', z.string());
    await expect(
      Promise.all([apiRequest('/first', z.string()), apiRequest('/second', z.string())]),
    ).resolves.toEqual(['/first', '/second']);
    releaseSlowResponse();
    await expect(slow).resolves.toBe('/slow');

    const paths = fetchMock.mock.calls.map(([url]) => String(url));
    expect(paths.filter((path) => path.endsWith('/auth/refresh'))).toHaveLength(1);
    expect(paths).toHaveLength(7);
  });

  it('returns a second 401 without refreshing or retrying again', async () => {
    vi.stubGlobal('fetch', fetchMock);
    accessTokenStore.set('expired');
    fetchMock
      .mockResolvedValueOnce(new Response(null, { status: 401 }))
      .mockResolvedValueOnce(Response.json({ accessToken: 'renewed', userId: USER_ID }))
      .mockResolvedValueOnce(new Response(null, { status: 401 }));

    await expect(apiRequest('/private', z.unknown())).rejects.toMatchObject({ status: 401 });
    expect(fetchMock.mock.calls.map(([url]) => url)).toEqual([
      '/private',
      '/api/v1/auth/refresh',
      '/private',
    ]);
  });

  it('refreshes an expired access token before retrying logout with the cookie and CSRF header', async () => {
    vi.stubGlobal('fetch', fetchMock);
    accessTokenStore.set('expired');
    fetchMock
      .mockResolvedValueOnce(new Response(null, { status: 401 }))
      .mockResolvedValueOnce(Response.json({ accessToken: 'renewed', userId: USER_ID }))
      .mockResolvedValueOnce(new Response(null, { status: 204 }));

    await expect(
      apiRequestEmpty('/api/v1/auth/logout', { method: 'POST' }),
    ).resolves.toBeUndefined();

    const requests = fetchMock.mock.calls.map(([url, init]) => ({
      url,
      method: init?.method,
      auth: new Headers(init?.headers).get('Authorization'),
      csrf: new Headers(init?.headers).get('X-Requested-With'),
      credentials: init?.credentials,
    }));
    expect(requests).toEqual([
      {
        url: '/api/v1/auth/logout',
        method: 'POST',
        auth: 'Bearer expired',
        csrf: 'XMLHttpRequest',
        credentials: 'include',
      },
      {
        url: '/api/v1/auth/refresh',
        method: 'POST',
        auth: null,
        csrf: 'XMLHttpRequest',
        credentials: 'include',
      },
      {
        url: '/api/v1/auth/logout',
        method: 'POST',
        auth: 'Bearer renewed',
        csrf: 'XMLHttpRequest',
        credentials: 'include',
      },
    ]);
  });

  it('clears the session when a shared browser cookie belongs to a different account', async () => {
    vi.stubGlobal('fetch', fetchMock);
    accessTokenStore.set('expired', USER_ID);
    fetchMock.mockResolvedValueOnce(new Response(null, { status: 401 })).mockResolvedValueOnce(
      Response.json({
        accessToken: 'other-account',
        userId: 'ca731534-e4a7-48eb-b766-4df1bb021699',
      }),
    );

    await expect(apiRequest('/private', z.unknown())).rejects.toMatchObject({
      kind: 'invalid-response',
    });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(accessTokenStore.get()).toBeNull();
  });

  it('does not replay a request under a new session when its 401 arrives late', async () => {
    vi.stubGlobal('fetch', fetchMock);
    accessTokenStore.set('previous-account');
    let unauthorized = () => {};
    fetchMock.mockImplementation(
      () =>
        new Promise((resolve) => {
          unauthorized = () => resolve(new Response(null, { status: 401 }));
        }),
    );

    const request = apiRequest('/private', z.unknown());
    accessTokenStore.set('new-account');
    unauthorized();

    await expect(request).rejects.toMatchObject({ status: 401 });
    expect(fetchMock).toHaveBeenCalledOnce();
    expect(accessTokenStore.get()).toBe('new-account');
  });
});
