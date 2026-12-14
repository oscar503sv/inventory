import { describe, expect, it } from 'vitest';

import { safeNextPath } from './next-path';

describe('safeNextPath', () => {
  it('accepts relative routes with a query and fragment', () => {
    expect(safeNextPath('/inventory/stock?sort=name#panel')).toBe(
      '/inventory/stock?sort=name#panel',
    );
  });

  it.each([
    null,
    '//outside.example',
    '//localhost/inventory/stock',
    '/\\outside.example',
    'https://outside.example',
    'http://localhost/inventory/stock',
    '/.//outside.example',
    '/login/',
    '/log%69n',
    '/%2foutside.example',
    '/%09/outside.example',
    '/%0A/outside.example',
    `/${'a'.repeat(2100)}`,
  ])('rejects unsafe or recursive target %s', (target) => {
    expect(safeNextPath(target)).toBeNull();
  });
});
