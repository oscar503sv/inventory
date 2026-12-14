import { afterEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';

import i18n from '@/app/i18n';

import { ApiError } from './api-error';
import { accessTokenStore, apiRequest } from './client';
import { resolveApiErrorMessageKey } from './error-messages';

const fetchMock = vi.fn<typeof fetch>();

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
