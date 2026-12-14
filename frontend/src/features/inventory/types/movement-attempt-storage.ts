import { z } from 'zod';

import { movementTypeSchema } from '../api/inventory';
import type { MovementType } from '../api/inventory';

const attemptSchema = z.strictObject({
  movementType: movementTypeSchema,
  key: z.uuid(),
  fingerprint: z.string().regex(/^[a-f0-9]{64}$/),
});

export type StoredMovementAttempt = z.infer<typeof attemptSchema>;

export async function movementFingerprint(payload: unknown) {
  const bytes = new TextEncoder().encode(JSON.stringify(payload));
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

function attemptSlot(userId: string, movementType: MovementType, fingerprint: string) {
  return `inventory.movementAttempt.v1:${userId}:${movementType}:${fingerprint}`;
}

export function readMovementAttempt(
  userId: string,
  movementType: MovementType,
  fingerprint: string,
) {
  try {
    const value = window.sessionStorage.getItem(attemptSlot(userId, movementType, fingerprint));
    if (value === null) return undefined;
    const decoded: unknown = JSON.parse(value);
    const record = attemptSchema.safeParse(decoded).data;
    return record?.movementType === movementType && record.fingerprint === fingerprint
      ? record
      : undefined;
  } catch {
    return undefined;
  }
}

export function saveMovementAttempt(userId: string, record: StoredMovementAttempt) {
  try {
    window.sessionStorage.setItem(
      attemptSlot(userId, record.movementType, record.fingerprint),
      JSON.stringify(record),
    );
  } catch {
    // The open form retains its attempt when browser storage is blocked.
  }
}

export function clearMovementAttempt(userId: string, record: StoredMovementAttempt) {
  const { fingerprint, key, movementType } = record;
  try {
    if (readMovementAttempt(userId, movementType, fingerprint)?.key === key) {
      window.sessionStorage.removeItem(attemptSlot(userId, movementType, fingerprint));
    }
  } catch {
    // A storage failure must not turn a confirmed write into a retry.
  }
}
