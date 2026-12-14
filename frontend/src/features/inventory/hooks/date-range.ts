import { z } from 'zod';

const schema = z.iso.date();
const DAY_MS = 86_400_000;
const MAX_WINDOW_MS = 366 * DAY_MS;

export function getDateRange(from: string, to: string) {
  if (
    (from && (!schema.safeParse(from).success || from.startsWith('0000-'))) ||
    (to && (!schema.safeParse(to).success || to.startsWith('0000-')))
  )
    return { error: 'inventory.dates.invalid' } as const;

  if (from && to && from > to) return { error: 'inventory.dates.reversed' } as const;

  // PostgreSQL stores timestamps at microsecond precision.
  const fromUtc = from ? from + 'T00:00:00Z' : undefined;
  const toUtc = to ? to + 'T23:59:59.999999Z' : undefined;
  if (fromUtc && toUtc && Date.parse(toUtc) - Date.parse(fromUtc) > MAX_WINDOW_MS)
    return { error: 'inventory.dates.window' } as const;

  return { filters: { fromUtc, toUtc } } as const;
}
