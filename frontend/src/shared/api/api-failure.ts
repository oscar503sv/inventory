import { ApiError } from './api-error';

export type ApiFailure =
  | 'network'
  | 'invalidResponse'
  | 'validation'
  | 'conflict'
  | 'duplicate'
  | 'concurrency'
  | 'warehouseHasStock'
  | 'unauthorized'
  | 'forbidden'
  | 'notFound'
  | 'rateLimit'
  | 'serverError'
  | 'unknown';

export function classifyApiFailure(error: unknown): ApiFailure {
  if (!(error instanceof ApiError)) return 'unknown';
  if (error.kind === 'network') return 'network';
  if (error.kind === 'invalid-response') return 'invalidResponse';

  switch (error.code) {
    case 'conflict.duplicate':
      return 'duplicate';
    case 'concurrency.conflict':
      return 'concurrency';
    case 'warehouse.has_stock':
      return 'warehouseHasStock';
  }

  switch (error.status) {
    case 400:
    case 422:
      return 'validation';
    case 409:
      return 'conflict';
    case 401:
      return 'unauthorized';
    case 403:
      return 'forbidden';
    case 404:
      return 'notFound';
    case 429:
      return 'rateLimit';
    default:
      return error.status !== null && error.status >= 500 ? 'serverError' : 'unknown';
  }
}
