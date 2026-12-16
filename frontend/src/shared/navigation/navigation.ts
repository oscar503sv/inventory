import {
  ArrowLeftRight,
  Boxes,
  ClipboardList,
  Package,
  Ruler,
  ScrollText,
  Tags,
  Tag,
  Users,
  Warehouse,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';

import { canReadWarehouses, permissionCodes } from '@/shared/auth/permissions';
import type { PermissionCode } from '@/shared/auth/permissions';

export type NavigationSectionId = 'operation' | 'catalog' | 'administration';

export type NavigationItemLabelKey =
  | 'nav.items.stock'
  | 'nav.items.movements'
  | 'nav.items.kardex'
  | 'nav.items.products'
  | 'nav.items.categories'
  | 'nav.items.brands'
  | 'nav.items.units'
  | 'nav.items.users'
  | 'nav.items.warehouses'
  | 'nav.items.audit';

export type NavigationSectionLabelKey =
  'nav.sections.operation' | 'nav.sections.catalog' | 'nav.sections.administration';

export interface NavigationItem {
  id: string;
  path: string;
  labelKey: NavigationItemLabelKey;
  icon: LucideIcon;
  requiredPermission: PermissionCode;
}

export interface NavigationSection {
  id: NavigationSectionId;
  labelKey: NavigationSectionLabelKey;
  requiredPermission?: PermissionCode;
  items: NavigationItem[];
}

export const navigationSections: readonly NavigationSection[] = [
  {
    id: 'operation',
    labelKey: 'nav.sections.operation',
    items: [
      {
        id: 'stock',
        path: '/inventory/stock',
        labelKey: 'nav.items.stock',
        icon: Boxes,
        requiredPermission: permissionCodes.inventoryRead,
      },
      {
        id: 'movements',
        path: '/inventory/movements',
        labelKey: 'nav.items.movements',
        icon: ArrowLeftRight,
        requiredPermission: permissionCodes.inventoryRead,
      },
      {
        id: 'kardex',
        path: '/inventory/kardex',
        labelKey: 'nav.items.kardex',
        icon: ScrollText,
        requiredPermission: permissionCodes.inventoryRead,
      },
    ],
  },
  {
    id: 'catalog',
    labelKey: 'nav.sections.catalog',
    items: [
      {
        id: 'products',
        path: '/catalog/products',
        labelKey: 'nav.items.products',
        icon: Package,
        requiredPermission: permissionCodes.productsRead,
      },
      {
        id: 'categories',
        path: '/catalog/categories',
        labelKey: 'nav.items.categories',
        icon: Tags,
        requiredPermission: permissionCodes.productsRead,
      },
      {
        id: 'brands',
        path: '/catalog/brands',
        labelKey: 'nav.items.brands',
        icon: Tag,
        requiredPermission: permissionCodes.productsRead,
      },
      {
        id: 'units',
        path: '/catalog/units',
        labelKey: 'nav.items.units',
        icon: Ruler,
        requiredPermission: permissionCodes.productsRead,
      },
    ],
  },
  {
    id: 'administration',
    labelKey: 'nav.sections.administration',
    items: [
      {
        id: 'users',
        path: '/administration/users',
        labelKey: 'nav.items.users',
        icon: Users,
        requiredPermission: permissionCodes.usersManage,
      },
      {
        id: 'warehouses',
        path: '/administration/warehouses',
        labelKey: 'nav.items.warehouses',
        icon: Warehouse,
        requiredPermission: permissionCodes.warehousesRead,
      },
      {
        id: 'audit',
        path: '/administration/audit',
        labelKey: 'nav.items.audit',
        icon: ClipboardList,
        requiredPermission: permissionCodes.auditRead,
      },
    ],
  },
];

/**
 * Returns only the sections and items the user can reach. Sections become visible when at least
 * one of their items is permitted, so an empty group never renders.
 */
export function filterNavigationByPermissions(
  sections: readonly NavigationSection[],
  permissions: readonly string[],
): NavigationSection[] {
  const granted = new Set(permissions);

  return sections.flatMap((section) => {
    if (section.requiredPermission && !granted.has(section.requiredPermission)) {
      return [];
    }

    const items = section.items.filter((item) =>
      hasPagePermission(permissions, item.requiredPermission),
    );
    return items.length > 0 ? [{ ...section, items }] : [];
  });
}

export interface NavigationMatch {
  section: NavigationSection;
  item: NavigationItem;
}

export function findNavigationMatch(pathname: string): NavigationMatch | null {
  for (const section of navigationSections) {
    const item = section.items.find((candidate) => candidate.path === pathname);
    if (item) return { section, item };
  }
  return null;
}

export function hasPagePermission(
  permissions: readonly string[],
  requiredPermission: PermissionCode,
) {
  return requiredPermission === permissionCodes.warehousesRead
    ? canReadWarehouses(permissions)
    : permissions.includes(requiredPermission);
}
