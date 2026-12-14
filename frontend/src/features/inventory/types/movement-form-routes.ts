import { permissionCodes } from '@/shared/auth/permissions';

export const MOVEMENTS_PATH = '/inventory/movements';
export const MOVEMENT_FORMS = {
  Entry: {
    slug: 'new-entry',
    endpoint: 'entries',
    permission: permissionCodes.inventoryEntryCreate,
  },
  Exit: { slug: 'new-exit', endpoint: 'exits', permission: permissionCodes.inventoryExitCreate },
  Transfer: {
    slug: 'new-transfer',
    endpoint: 'transfers',
    permission: permissionCodes.inventoryTransferCreate,
  },
  Adjustment: {
    slug: 'new-adjustment',
    endpoint: 'adjustments',
    permission: permissionCodes.inventoryAdjustCreate,
  },
} as const;

export const MOVEMENT_FORM_TYPES = Object.keys(MOVEMENT_FORMS) as (keyof typeof MOVEMENT_FORMS)[];
