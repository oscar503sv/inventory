import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';

import type { DataColumn } from '@/shared/list/DataTable';
import { FilterBar } from '@/shared/list/FilterBar';

import { getKardex } from '../api/inventory';
import type { KardexRow } from '../api/inventory';
import { DateFilters } from '../components/DateFilters';
import { InventoryTable } from '../components/InventoryTable';
import { MovementTypeBadge } from '../components/MovementTypeBadge';
import { ProductFilter } from '../components/ProductFilter';
import { WarehouseFilter } from '../components/WarehouseFilter';
import { useInventoryFilters } from '../hooks/use-inventory-filters';
import { useInventoryFormat } from '../hooks/use-inventory-format';

export default function KardexPage() {
  const { t } = useTranslation();
  const { productId, warehouseId, paging, setPaging, dates, from, to, setFilter, reset } =
    useInventoryFilters();
  const format = useInventoryFormat();
  const hasSelection = Boolean(productId && warehouseId);
  const request = { ...paging, ...dates.filters, productId, warehouseId };
  const query = useQuery({
    queryKey: ['inventory', 'kardex', request],
    queryFn: ({ signal }) => getKardex(request, signal),
    enabled: hasSelection && !dates.error,
    retry: false,
  });
  const columns: DataColumn<KardexRow>[] = [
    {
      id: 'date',
      size: 190,
      header: t('inventory.fields.date'),
      cell: ({ row }) => (
        <time dateTime={row.original.timestampUtc}>{format.date(row.original.timestampUtc)}</time>
      ),
    },
    {
      id: 'number',
      size: 224,
      header: t('inventory.fields.number'),
      cell: ({ row }) => <span className="whitespace-nowrap">{row.original.movementNumber}</span>,
    },
    {
      id: 'type',
      size: 160,
      header: t('inventory.fields.type'),
      cell: ({ row }) => <MovementTypeBadge type={row.original.movementType} />,
    },
    {
      id: 'quantity',
      size: 125,
      header: t('inventory.fields.change'),
      meta: { isNumeric: true },
      cell: ({ row }) => format.quantity(row.original.quantity),
    },
    {
      id: 'balance',
      size: 155,
      header: t('inventory.fields.balance'),
      meta: { isNumeric: true },
      cell: ({ row }) => format.quantity(row.original.runningBalance),
    },
  ];
  const title = t('inventory.kardex.title');
  const first = query.data?.items[0];

  return (
    <section aria-labelledby="kardex-title" className="space-y-4">
      <h1 id="kardex-title" className="text-2xl font-semibold tracking-tight">
        {title}
      </h1>
      <FilterBar
        appliedCount={[productId, warehouseId, from, to].filter(Boolean).length}
        onReset={() => reset()}
      >
        <ProductFilter id={productId} isRequired onChange={(id) => setFilter('productId', id)} />
        <WarehouseFilter
          id={warehouseId}
          isRequired
          onChange={(id) => setFilter('warehouseId', id)}
        />
        <DateFilters from={from} to={to} dates={dates} onChange={setFilter} />
      </FilterBar>
      {!hasSelection ? (
        <p
          role="status"
          className="rounded-lg border border-border bg-surface p-6 text-sm text-text-muted"
        >
          {t('inventory.kardex.selection')}
        </p>
      ) : (
        !dates.error && (
          <InventoryTable
            title={title}
            columns={columns}
            getRowId={(row) => row.movementNumber}
            query={query}
            paging={paging}
            onPaging={setPaging}
            emptyMessage={t('inventory.kardex.empty')}
          >
            {first && (
              <div className="border-b border-border px-3 py-3 text-sm">
                <p className="font-medium">
                  {t('inventory.kardex.opening', {
                    balance: format.quantity(first.runningBalance - first.quantity),
                  })}
                </p>
                <p className="mt-1 text-xs text-text-muted">{t('inventory.kardex.openingHelp')}</p>
              </div>
            )}
          </InventoryTable>
        )
      )}
    </section>
  );
}
