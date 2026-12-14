import { useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { TriangleAlert } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import { useWarehouseScope } from '@/features/administration/warehouses/warehouse-scope-context';
import type { DataColumn } from '@/shared/list/DataTable';
import { FilterBar } from '@/shared/list/FilterBar';
import { QueryError } from '@/shared/list/QueryError';

import { getStock } from '../api/inventory';
import type { StockRow } from '../api/inventory';
import { InventoryTable } from '../components/InventoryTable';
import { ProductFilter } from '../components/ProductFilter';
import { WarehouseFilter } from '../components/WarehouseFilter';
import { ALL_WAREHOUSES, useInventoryFilters } from '../hooks/use-inventory-filters';
import { useInventoryFormat } from '../hooks/use-inventory-format';
import { useProductLookup } from '../hooks/use-product-lookup';

export default function StockPage() {
  const { t } = useTranslation();
  const filters = useInventoryFilters();
  const { search, replace, productId, paging, setPaging, setFilter, reset } = filters;
  const scope = useWarehouseScope();
  const hasWarehouseParam = search.has('warehouseId');
  const defaultWarehouse = scope.warehouseId ?? ALL_WAREHOUSES;
  const warehouseId = hasWarehouseParam ? filters.warehouseId : (scope.warehouseId ?? undefined);

  useEffect(() => {
    if (!scope.isLoading && !scope.error && !hasWarehouseParam)
      replace({ warehouseId: defaultWarehouse });
  }, [defaultWarehouse, hasWarehouseParam, replace, scope.error, scope.isLoading]);

  const hasWarehouseFilter = Boolean(warehouseId && warehouseId !== scope.warehouseId);
  const request = { ...paging, warehouseId, productId };
  const query = useQuery({
    queryKey: ['inventory', 'stock', request],
    queryFn: ({ signal }) => getStock(request, signal),
    enabled: hasWarehouseParam || (!scope.isLoading && !scope.error),
    retry: false,
  });
  const format = useInventoryFormat();
  const lookup = useProductLookup(query.data?.items.map((item) => item.productId) ?? []);
  const warehouseNames = new Map(scope.warehouses.map(({ id, name }) => [id, name]));
  const columns: DataColumn<StockRow>[] = [
    {
      id: 'product',
      size: 240,
      header: t('inventory.fields.product'),
      cell: ({ row }) => {
        const item = lookup.products.get(row.original.productId);
        return item ? (
          <div className="leading-tight">
            <span className="block font-medium">{item.name}</span>
            <span className="block text-xs text-text-muted">{item.sku}</span>
          </div>
        ) : (
          <span className="wrap-anywhere">{row.original.productId}</span>
        );
      },
    },
    {
      id: 'warehouse',
      size: 200,
      header: t('inventory.fields.warehouse'),
      cell: ({ row }) => (
        <span className="wrap-anywhere">
          {warehouseNames.get(row.original.warehouseId) ?? row.original.warehouseId}
        </span>
      ),
    },
    ...(
      [
        ['quantity', 'inventory.fields.quantity'],
        ['reservedQuantity', 'inventory.fields.reserved'],
        ['availableQuantity', 'inventory.fields.available'],
      ] as const
    ).map(([accessorKey, label]) => ({
      id: accessorKey,
      size: 110,
      header: t(label),
      meta: { isNumeric: true },
      cell: ({ row }: { row: { original: StockRow } }) =>
        format.quantity(row.original[accessorKey]),
    })),
    {
      id: 'minimum',
      size: 190,
      header: t('inventory.fields.minimum'),
      meta: { isNumeric: true },
      cell: ({ row }) => {
        const product = lookup.products.get(row.original.productId);
        if (!product)
          return t(lookup.isLoading ? 'common.loading' : 'inventory.fields.unavailable');
        return (
          <div className="leading-tight">
            {format.quantity(product.minimumStock)}
            {row.original.quantity < product.minimumStock && (
              <span className="flex items-center justify-end gap-1 text-xs font-medium text-warning">
                <TriangleAlert aria-hidden="true" className="size-3.5" />
                {t('inventory.stock.belowMinimum')}
              </span>
            )}
          </div>
        );
      },
    },
  ];

  const title = t('inventory.stock.title');
  return (
    <section aria-labelledby="stock-title" className="space-y-4">
      <h1 id="stock-title" className="text-2xl font-semibold tracking-tight">
        {title}
      </h1>
      <FilterBar
        appliedCount={Number(hasWarehouseFilter) + Number(Boolean(productId))}
        onReset={() => reset({ warehouseId: defaultWarehouse })}
      >
        <WarehouseFilter
          id={warehouseId}
          onChange={(id) => setFilter('warehouseId', id ?? ALL_WAREHOUSES)}
        />
        <ProductFilter id={productId} onChange={(id) => setFilter('productId', id)} />
      </FilterBar>
      {scope.error && !hasWarehouseParam ? (
        <QueryError error={scope.error} onRetry={scope.retry} />
      ) : (
        <InventoryTable
          title={title}
          columns={columns}
          getRowId={(row) => row.warehouseId + row.productId}
          query={query}
          paging={paging}
          onPaging={setPaging}
          emptyMessage={t('inventory.stock.empty')}
        >
          {lookup.error && <QueryError error={lookup.error} onRetry={lookup.retry} />}
        </InventoryTable>
      )}
    </section>
  );
}
