import { useRef } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { useLocation, useNavigate } from 'react-router-dom';

import { FILTER_INPUT_CLASS, FilterBar } from '@/shared/list/FilterBar';

import { getMovements, MOVEMENT_TYPES } from '../api/inventory';
import { DateFilters } from '../components/DateFilters';
import { InventoryTable } from '../components/InventoryTable';
import { NewMovementMenu } from '../components/NewMovementMenu';
import { MovementDetailDrawer } from '../components/MovementDetailDrawer';
import { ProductFilter } from '../components/ProductFilter';
import { WarehouseFilter } from '../components/WarehouseFilter';
import { useInventoryFilters } from '../hooks/use-inventory-filters';

import { DETAIL_PARAM, movementLinkId, useMovementColumns } from '../hooks/useMovementColumns';

export default function MovementsPage() {
  const { t } = useTranslation();
  const location = useLocation();
  const navigate = useNavigate();
  const heading = useRef<HTMLHeadingElement>(null);
  const {
    search,
    replace,
    productId,
    warehouseId,
    type,
    paging,
    setPaging,
    dates,
    from,
    to,
    setFilter,
    reset,
  } = useInventoryFilters();
  const request = { ...paging, ...dates.filters, productId, warehouseId, type };
  const query = useQuery({
    queryKey: ['inventory', 'movements', request],
    queryFn: ({ signal }) => getMovements(request, signal),
    enabled: !dates.error,
    retry: false,
  });
  const selected = search.get(DETAIL_PARAM);

  const columns = useMovementColumns();

  const title = t('inventory.movements.title');
  return (
    <section aria-labelledby="movements-title" className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1
          id="movements-title"
          ref={heading}
          tabIndex={-1}
          className="text-2xl font-semibold tracking-tight"
        >
          {title}
        </h1>
        <NewMovementMenu />
      </div>
      <FilterBar
        appliedCount={[productId, warehouseId, type, from, to].filter(Boolean).length}
        onReset={() => reset()}
      >
        <ProductFilter id={productId} onChange={(id) => setFilter('productId', id)} />
        <WarehouseFilter id={warehouseId} onChange={(id) => setFilter('warehouseId', id)} />
        <label className="block min-w-0 space-y-1 text-sm font-medium">
          <span className="block">{t('inventory.fields.type')}</span>
          <select
            value={type ?? ''}
            onChange={(event) => setFilter('type', event.target.value)}
            className={FILTER_INPUT_CLASS}
          >
            <option value="">{t('inventory.filters.allTypes')}</option>
            {MOVEMENT_TYPES.map((option) => (
              <option key={option} value={option}>
                {t(`inventory.types.${option}`)}
              </option>
            ))}
          </select>
        </label>
        <DateFilters from={from} to={to} dates={dates} onChange={setFilter} />
      </FilterBar>
      {!dates.error && (
        <InventoryTable
          title={title}
          columns={columns}
          getRowId={(row) => row.id}
          query={query}
          paging={paging}
          onPaging={setPaging}
          emptyMessage={t('inventory.movements.empty')}
        />
      )}
      <MovementDetailDrawer
        id={selected}
        onClose={() => {
          if (location.state?.fromMovementList === true) void navigate(-1);
          else replace({ [DETAIL_PARAM]: undefined });
        }}
        restoreFocus={(movementId) => {
          const link = movementId && document.getElementById(movementLinkId(movementId));
          (link || heading.current)?.focus();
        }}
      />
    </section>
  );
}
