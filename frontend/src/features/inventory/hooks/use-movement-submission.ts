import { useEffect, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import type { UseFormReturn } from 'react-hook-form';

import { ApiError } from '@/shared/api/api-error';

import { createMovement, movementPayload } from '../api/movement-write';
import type { MovementType } from '../api/inventory';
import {
  classifyMovementFailure,
  movementErrorField,
  problemProductId,
} from '../types/movement-failure';
import type { MovementFailure } from '../types/movement-failure';
import type { MovementFormValues } from '../types/movement-form';

interface Attempt {
  key: string;
  rejectedPayload?: string;
  unresolvedValues?: MovementFormValues;
}

interface Feedback {
  kind: MovementFailure;
  shouldFocusField?: boolean;
  showAlert?: boolean;
  retryAfter?: number;
}

export function useMovementSubmission(
  kind: MovementType,
  form: UseFormReturn<MovementFormValues>,
  resetValues: () => MovementFormValues,
  findShortages: (values: MovementFormValues) => Promise<number[]>,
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

  async function showFailure(
    error: unknown,
    current: Attempt,
    values: MovementFormValues,
    fingerprint: string,
  ) {
    const failure = classifyMovementFailure(error);
    const apiError = error instanceof ApiError ? error : undefined;
    if (failure === 'keyConflict') current.rejectedPayload = fingerprint;
    if (failure === 'uncertain' || failure === 'concurrency') current.unresolvedValues = values;
    else if (failure !== 'rateLimit' && failure !== 'forbidden')
      current.unresolvedValues = undefined;
    setIsUnresolved(Boolean(current.unresolvedValues));

    if (failure === 'concurrency') {
      await client.invalidateQueries({ queryKey: ['inventory', 'stock'] });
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
      const productId = apiError && problemProductId(apiError);
      const matching = productId
        ? values.lines.findIndex((line) => line.productId === productId)
        : -1;
      const lines =
        matching >= 0
          ? [matching]
          : values.lines.length === 1
            ? [0]
            : failure === 'insufficient'
              ? await findShortages(values)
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
    });
  }

  async function submit(values: MovementFormValues) {
    if (pending.current || blockedUntil > Date.now()) return;
    const outgoing = attempt.current?.unresolvedValues ?? values;
    const payload = movementPayload(kind, outgoing);
    const fingerprint = JSON.stringify(payload);
    if (attempt.current?.rejectedPayload === fingerprint) {
      setFeedback({ kind: 'keyConflict', showAlert: true });
      return;
    }

    // Keep the UUID and exact payload while an outcome is uncertain: the first write may have committed.
    // Once the server proves a key belongs to different content, only an edited payload gets a new UUID.
    if (!attempt.current || attempt.current.rejectedPayload)
      attempt.current = { key: crypto.randomUUID() };
    const current = attempt.current;
    pending.current = true;
    setIsPending(true);
    setSuccess(null);
    setFeedback(null);
    form.clearErrors();
    try {
      const result = await createMovement(kind, payload, current.key);
      attempt.current = null;
      setIsUnresolved(false);
      form.reset(resetValues());
      setSuccess(result);
      await Promise.all(
        ['stock', 'movements', 'kardex'].map((scope) =>
          client.invalidateQueries({ queryKey: ['inventory', scope] }),
        ),
      );
    } catch (error) {
      await showFailure(error, current, outgoing, fingerprint);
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
    feedback,
    clearFeedback: () => setFeedback(null),
    success,
    isPending,
    isUnresolved,
    isRateLimited: blockedUntil > 0,
  };
}
