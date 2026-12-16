export const WAREHOUSES_PATH = '/administration/warehouses';
export const WAREHOUSE_EDIT_PARAM = 'warehouse';
export const WAREHOUSE_NEW_PARAM = 'new';
export const NEW_WAREHOUSE_LINK_ID = 'new-warehouse-link';

export function editWarehouseFocusId(id: string) {
  return 'warehouse-edit-' + id;
}
