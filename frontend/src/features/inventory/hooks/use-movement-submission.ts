import { useEffect, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import type { UseFormReturn } from 'react-hook-form';

import { ApiError } from '@/shared/api/api-error';
import { WAREHOUSE_SCOPE_QUERY_KEY } from '@/shared/warehouse-scope/api';

import { createMovement, movementPayload } from '../api/movement-write';
import type { MovementType } from '../api/inventory';
import {
  clearMovementAttempt,
  movementFingerprint,
  readMovementAttempt,
  saveMovementAttempt,
} from '../types/movement-attempt-storage';
import type { StoredMovementAttempt } from '../types/movement-attempt-storage';
import {
  classifyMovementFailure,
  missingProductId,
  movementErrorField,
} from '../types/movement-failure';
import type { MovementFailure } from '../types/movement-failure';
import type { MovementFormValues } from '../types/movement-form';

interface Attempt extends StoredMovementAttempt {
  isRejected?: boolean;
  mayHaveCommitted?: boolean;
  unresolvedValues?: MovementFormValues;
}

interface Feedback {
  kind: MovementFailure;
  shouldFocusField?: boolean;
  showAlert?: boolean;
  retryAfter?: number;
  warehouseId?: string;
}

export function useMovementSubmission(
  kind: MovementType,
  userId: string,
  form: UseFormReturn<MovementFormValues>,
  resetValues: () => MovementFormValues,
) {
  const client = useQueryClient();
  const attempt = useRef<Attempt | null>(null);
  const pending = useRef(false);
  const [isPending, setIsPending] = useState(false);
  const [isUnresolved, setIsUnresolved] = useState(false);
  const [blockedUntil, setBlockedUntil] = useState(0);
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const [success, setSuccess] = useState<Awaited<ReturnType<typeof createMovement>> | null>(null);

  useEffect(() => {
    if (!blockedUntil) return;
    const delay = Math.min(2_147_483_647, Math.max(0, blockedUntil - Date.now()));
    const timer = window.setTimeout(() => {
      setBlockedUntil(blockedUntil > Date.now() ? blockedUntil - 1 : 0);
    }, delay);
    return () => window.clearTimeout(timer);
  }, [blockedUntil]);

  async function showFailure(error: unknown, current: Attempt, values: MovementFormValues) {
    const failure = classifyMovementFailure(error);
    const apiError = error instanceof ApiError ? error : undefined;
    const isUncertain = ['uncertain', 'concurrency', 'inProgress'].includes(failure);
    if (failure === 'keyConflict') current.isRejected = true;
    if (isUncertain) current.mayHaveCommitted = true;
    // A rejection can precede the idempotency check, so it cannot resolve a previous uncertain write.
    if (current.isRejected || !current.mayHaveCommitted) clearMovementAttempt(userId, current);
    current.unresolvedValues =
      isUncertain ||
      (current.mayHaveCommitted && ['rateLimit', 'forbidden', 'sessionExpired'].includes(failure))
        ? values
        : undefined;
    setIsUnresolved(Boolean(current.unresolvedValues));

    if (failure === 'concurrency') {
      await client.invalidateQueries({ queryKey: ['inventory', 'stock'] });
    }
    if (failure === 'warehouseInactive') {
      void client.invalidateQueries({ queryKey: WAREHOUSE_SCOPE_QUERY_KEY });
    }
    if (failure === 'rateLimit' && apiError?.retryAfterSeconds) {
      setBlockedUntil(Date.now() + apiError.retryAfterSeconds * 1000);
    }

    let shouldFocusField = false;
    let showAlert = true;
    if (failure === 'validation' && apiError?.problem?.errors) {
      const fields = Object.keys(apiError.problem.errors).map((key) =>
        movementErrorField(key, values.lines.length, kind),
      );
      const mapped = fields.filter((field) => field !== undefined && field !== 'lines');
      for (const field of mapped) form.setError(field, { type: 'server', message: 'serverField' });
      shouldFocusField = mapped.length > 0;
      showAlert = fields.length === 0 || mapped.length !== fields.length;
    }
    if (failure === 'insufficient' || failure === 'productMissing') {
      const productId =
        apiError?.details?.productId ??
        (failure === 'productMissing' && apiError ? missingProductId(apiError) : undefined);
      const matching = productId
        ? values.lines.findIndex((line) => line.productId.toLowerCase() === productId.toLowerCase())
        : -1;
      const lines =
        matching >= 0
          ? [matching]
          : failure === 'productMissing' && values.lines.length === 1
            ? [0]
            : [];
      for (const index of lines)
        form.setError(
          failure === 'insufficient' ? `lines.${index}.quantity` : `lines.${index}.productId`,
          { type: 'server', message: failure },
        );
      shouldFocusField = lines.length > 0;
    }
    setFeedback({
      kind: failure,
      shouldFocusField,
      showAlert,
      retryAfter: apiError?.retryAfterSeconds ?? undefined,
      warehouseId: apiError?.details?.warehouseId,
    });
  }

  async function submit(values: MovementFormValues) {
    if (pending.current || blockedUntil > Date.now()) return;
    const outgoing = attempt.current?.unresolvedValues ?? values;
    const payload = movementPayload(kind, outgoing);
    pending.current = true;
    setIsPending(true);
    setSuccess(null);
    setFeedback(null);
    form.clearErrors();

    try {
      const fingerprint = await movementFingerprint(payload);
      const previous = attempt.current?.fingerprint === fingerprint ? attempt.current : undefined;
      if (previous?.isRejected) {
        setFeedback({ kind: 'keyConflict', showAlert: true });
        return;
      }

      // Reserve the UUID before sending so a route change or a lost response can replay the same write.
      const stored = readMovementAttempt(userId, kind, fingerprint);
      const record = stored ?? {
        movementType: kind,
        key: previous?.key ?? crypto.randomUUID(),
        fingerprint,
      };
      const current: Attempt = {
        ...record,
        mayHaveCommitted: Boolean(stored || previous?.mayHaveCommitted),
      };
      attempt.current = current;
      saveMovementAttempt(userId, record);
      let result;
      try {
        result = await createMovement(kind, payload, current.key);
      } catch (error) {
        await showFailure(error, current, outgoing);
        return;
      }

      clearMovementAttempt(userId, current);
      attempt.current = null;
      setIsUnresolved(false);
      form.reset(resetValues());
      setSuccess(result);
      await Promise.all(
        ['stock', 'movements', 'kardex'].map((scope) =>
          client.invalidateQueries({ queryKey: ['inventory', scope] }),
        ),
      );
    } finally {
      pending.current = false;
      setIsPending(false);
    }
  }

  return {
    submit,
    retry: () => {
      const values = attempt.current?.unresolvedValues;
      if (values) void submit(values);
    },
    discard: () => {
      if (pending.current || !attempt.current?.unresolvedValues) return;
      clearMovementAttempt(userId, attempt.current);
      attempt.current = null;
      setIsUnresolved(false);
      setBlockedUntil(0);
      setFeedback(null);
      form.reset(resetValues());
    },
    feedback,
    clearFeedback: () => setFeedback(null),
    success,
    isPending,
    isUnresolved,
    isRateLimited: blockedUntil > 0,
  };
}
