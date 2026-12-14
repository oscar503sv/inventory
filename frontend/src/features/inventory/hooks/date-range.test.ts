import { describe, expect, it } from 'vitest';

import { getDateRange } from './date-range';

describe('Inventory date window', () => {
  it('accepts exactly 366 inclusive UTC days in a leap year', () => {
    expect(getDateRange('2024-01-01', '2024-12-31')).toEqual({
      filters: { fromUtc: '2024-01-01T00:00:00Z', toUtc: '2024-12-31T23:59:59.999999Z' },
    });
  });

  it('rejects one day beyond the 366-day window in a leap year', () => {
    expect(getDateRange('2024-01-01', '2025-01-01')).toEqual({ error: 'inventory.dates.window' });
  });

  it('rejects February 29 in a common year', () => {
    expect(getDateRange('2025-02-29', '')).toEqual({ error: 'inventory.dates.invalid' });
  });
});
