export const permissionCodes = {
  productsRead: 'products.read',
  productsCreate: 'products.create',
  productsUpdate: 'products.update',
  productsDelete: 'products.delete',
  warehousesRead: 'warehouses.read',
  warehousesManage: 'warehouses.manage',
  inventoryRead: 'inventory.read',
  inventoryEntryCreate: 'inventory.entry.create',
  inventoryExitCreate: 'inventory.exit.create',
  inventoryAdjustCreate: 'inventory.adjust.create',
  inventoryAdjustApprove: 'inventory.adjust.approve',
  inventoryTransferCreate: 'inventory.transfer.create',
  inventoryTransferApprove: 'inventory.transfer.approve',
  suppliersRead: 'suppliers.read',
  suppliersCreate: 'suppliers.create',
  purchaseOrdersCreate: 'purchase_orders.create',
  purchaseOrdersApprove: 'purchase_orders.approve',
  reportsRead: 'reports.read',
  reportsExport: 'reports.export',
  usersManage: 'users.manage',
  rolesManage: 'roles.manage',
  permissionsManage: 'permissions.manage',
  auditRead: 'audit.read',
} as const;

export type PermissionCode = (typeof permissionCodes)[keyof typeof permissionCodes];

export const WAREHOUSE_READ_PERMISSIONS = [
  permissionCodes.warehousesRead,
  permissionCodes.inventoryRead,
] as const;

export function canReadWarehouses(permissions: readonly string[]) {
  return WAREHOUSE_READ_PERMISSIONS.some((permission) => permissions.includes(permission));
}
