import { renderHook } from '@testing-library/react';
import { expect, it } from 'vitest';

import { useInventoryFormat } from './use-inventory-format';

it('uses two decimal places by default and accepts a currency override', () => {
  const { result } = renderHook(useInventoryFormat);
  expect(result.current.formatCurrency(2)).toBe(
    new Intl.NumberFormat('es', { style: 'currency', currency: 'USD' }).format(2),
  );
  expect(result.current.formatCurrency(2, 'EUR')).toBe(
    new Intl.NumberFormat('es', { style: 'currency', currency: 'EUR' }).format(2),
  );
});
