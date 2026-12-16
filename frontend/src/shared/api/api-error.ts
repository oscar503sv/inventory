import type { ProblemDetails } from './problem-details';

export type ApiErrorKind = 'http' | 'network' | 'invalid-response';

/**
 * Transport-level failure. The backend `detail` is kept for diagnostics but never rendered:
 * the UI resolves a localized message from `code`, `kind` and `status` instead.
 */
export class ApiError extends Error {
  readonly kind: ApiErrorKind;
  readonly status: number | null;
  readonly retryAfterSeconds: number | null;
  readonly problem: ProblemDetails | null;

  get code() {
    return this.problem?.code;
  }

  get details() {
    return this.problem?.details;
  }

  constructor(
    kind: ApiErrorKind,
    status: number | null,
    problem: ProblemDetails | null,
    options?: { cause?: unknown; retryAfterSeconds?: number | null },
  ) {
    super(
      status === null ? 'API request failed' : `API request failed with status ${status}`,
      options,
    );
    this.name = 'ApiError';
    this.kind = kind;
    this.status = status;
    this.problem = problem;
    this.retryAfterSeconds = options?.retryAfterSeconds ?? null;
  }
}
