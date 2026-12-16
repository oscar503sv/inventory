import type { Warehouse } from '@/shared/warehouse-scope/api';

export const WAREHOUSE_IDS = {
  central: 'ca731534-e4a7-48eb-b766-4df1bb021699',
  north: 'ccb87ee8-e19f-4018-9bc8-6d9317415805',
} as const;

type WarehouseOverrides = Partial<Warehouse> & Pick<Warehouse, 'id' | 'name'>;

export function warehouseFixture(overrides: WarehouseOverrides): Warehouse {
  return {
    code: 'CENT',
    address: 'Calle 1',
    status: 'Active',
    version: 17,
    ...overrides,
  };
}

export const CENTRAL_WAREHOUSE = warehouseFixture({
  id: WAREHOUSE_IDS.central,
  name: 'Central',
});

export const NORTH_WAREHOUSE = warehouseFixture({
  id: WAREHOUSE_IDS.north,
  code: 'NORTE',
  name: 'Bodega Norte',
  address: 'Calle 2',
  status: 'Inactive',
});
