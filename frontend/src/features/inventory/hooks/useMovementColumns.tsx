import type { CellContext } from '@tanstack/react-table';
import { useTranslation } from 'react-i18next';
import { Link, useLocation } from 'react-router-dom';

import { useWarehouseScope } from '@/features/administration/warehouses/warehouse-scope-context';
import type { DataColumn } from '@/shared/list/DataTable';

import type { MovementSummary } from '../api/inventory';
import { MovementTypeBadge } from '../components/MovementTypeBadge';
import { useInventoryFormat } from './use-inventory-format';

export const DETAIL_PARAM = 'movement';
const DETAIL_FROM_LIST = { fromMovementList: true };

export function movementLinkId(id: string) {
  return 'movement-link-' + id;
}

function MovementDetailLink({ row }: CellContext<MovementSummary, unknown>) {
  const { search, hash } = useLocation();
  const params = new URLSearchParams(search);
  params.set(DETAIL_PARAM, row.original.id);
  return (
    <Link
      id={movementLinkId(row.original.id)}
      to={{ search: params.toString(), hash }}
      state={DETAIL_FROM_LIST}
      preventScrollReset
      className="font-medium whitespace-nowrap text-info underline underline-offset-2"
    >
      {row.original.movementNumber}
    </Link>
  );
}

export function useMovementColumns(): DataColumn<MovementSummary>[] {
  const { t } = useTranslation();
  const format = useInventoryFormat();
  const { warehouses } = useWarehouseScope();
  const warehouseNames = new Map(warehouses.map(({ id, name }) => [id, name]));

  return [
    {
      id: 'number',
      size: 224,
      header: t('inventory.fields.number'),
      cell: MovementDetailLink,
    },
    {
      id: 'type',
      size: 155,
      header: t('inventory.fields.type'),
      cell: ({ row }) => <MovementTypeBadge type={row.original.movementType} />,
    },
    {
      id: 'origin',
      size: 185,
      header: t('inventory.fields.origin'),
      cell: ({ row }) => (
        <span className="wrap-anywhere">
          {warehouseNames.get(row.original.warehouseId) ?? row.original.warehouseId}
        </span>
      ),
    },
    {
      id: 'destination',
      size: 185,
      header: t('inventory.fields.destination'),
      cell: ({ row }) => (
        <span className="wrap-anywhere">
          {row.original.destinationWarehouseId
            ? (warehouseNames.get(row.original.destinationWarehouseId) ??
              row.original.destinationWarehouseId)
            : t('inventory.fields.notApplicable')}
        </span>
      ),
    },
    {
      id: 'date',
      size: 190,
      header: t('inventory.fields.date'),
      cell: ({ row }) => (
        <time dateTime={row.original.createdAtUtc}>{format.date(row.original.createdAtUtc)}</time>
      ),
    },
    {
      id: 'lines',
      size: 90,
      header: t('inventory.fields.lines'),
      meta: { isNumeric: true },
      cell: ({ row }) => format.quantity(row.original.lineCount),
    },
  ];
}
