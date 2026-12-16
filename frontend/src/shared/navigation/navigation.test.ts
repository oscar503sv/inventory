import { describe, expect, it } from 'vitest';

import { permissionCodes } from '@/shared/auth/permissions';
import {
  filterNavigationByPermissions,
  findNavigationMatch,
  navigationSections,
} from '@/shared/navigation/navigation';

describe('filterNavigationByPermissions', () => {
  it('keeps only sections and items covered by the granted permissions', () => {
    const sections = filterNavigationByPermissions(navigationSections, [
      permissionCodes.inventoryRead,
    ]);

    expect(sections.map((section) => section.id)).toEqual(['operation', 'administration']);
    expect(sections[0]?.items.map((item) => item.id)).toEqual(['stock', 'movements', 'kardex']);
    expect(sections[1]?.items.map((item) => item.id)).toEqual(['warehouses']);
  });

  it('shows the warehouse route with warehouses.read alone', () => {
    const sections = filterNavigationByPermissions(navigationSections, [
      permissionCodes.warehousesRead,
    ]);
    expect(sections.map((section) => section.id)).toEqual(['administration']);
    expect(sections[0]?.items.map((item) => item.id)).toEqual(['warehouses']);
  });

  it('combines items from different sections independently', () => {
    const sections = filterNavigationByPermissions(navigationSections, [
      permissionCodes.productsRead,
      permissionCodes.auditRead,
    ]);

    expect(sections.map((section) => section.id)).toEqual(['catalog', 'administration']);
    expect(sections[1]?.items.map((item) => item.id)).toEqual(['audit']);
  });

  it('drops a section when a section-level permission is missing', () => {
    const restricted = [
      {
        ...navigationSections[0]!,
        requiredPermission: permissionCodes.usersManage,
      },
    ];

    expect(filterNavigationByPermissions(restricted, [permissionCodes.inventoryRead])).toEqual([]);
  });

  it('returns nothing without permissions', () => {
    expect(filterNavigationByPermissions(navigationSections, [])).toEqual([]);
  });

  it('shows every section when the user holds all permissions', () => {
    const sections = filterNavigationByPermissions(
      navigationSections,
      Object.values(permissionCodes),
    );

    expect(sections.map((section) => section.id)).toEqual([
      'operation',
      'catalog',
      'administration',
    ]);
  });
});

describe('findNavigationMatch', () => {
  it('resolves the active section and item for a known path', () => {
    const match = findNavigationMatch('/catalog/products');

    expect(match?.section.id).toBe('catalog');
    expect(match?.item.id).toBe('products');
  });

  it('returns null for unknown paths', () => {
    expect(findNavigationMatch('/missing')).toBeNull();
  });
});
