import { ApiError } from './api-error';

export type ApiErrorMessageKey =
  | 'errors.network'
  | 'errors.invalidResponse'
  | 'errors.unknown'
  | 'errors.status.badRequest'
  | 'errors.status.unauthorized'
  | 'errors.status.forbidden'
  | 'errors.status.notFound'
  | 'errors.status.conflict'
  | 'errors.status.unprocessable'
  | 'errors.status.tooManyRequests'
  | 'errors.status.serverError';

export function resolveApiErrorMessageKey(error: unknown): ApiErrorMessageKey {
  if (!(error instanceof ApiError)) return 'errors.unknown';
  if (error.kind === 'network') return 'errors.network';
  if (error.kind === 'invalid-response') return 'errors.invalidResponse';

  switch (error.status) {
    case 400:
      return 'errors.status.badRequest';
    case 401:
      return 'errors.status.unauthorized';
    case 403:
      return 'errors.status.forbidden';
    case 404:
      return 'errors.status.notFound';
    case 409:
      return 'errors.status.conflict';
    case 422:
      return 'errors.status.unprocessable';
    case 429:
      return 'errors.status.tooManyRequests';
    default:
      return error.status !== null && error.status >= 500
        ? 'errors.status.serverError'
        : 'errors.unknown';
  }
}
