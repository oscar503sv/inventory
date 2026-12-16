import { Pencil } from 'lucide-react';
import type { CellContext } from '@tanstack/react-table';
import { useTranslation } from 'react-i18next';
import { Link, useLocation } from 'react-router-dom';

import type { DataColumn } from '@/shared/list/DataTable';

import type { Warehouse } from './api';
import { WarehouseStatusBadge } from './WarehouseStatusBadge';
import {
  editWarehouseFocusId,
  WAREHOUSE_EDIT_PARAM,
  WAREHOUSE_NEW_PARAM,
} from './warehouse-routes';

function EditWarehouseLink({ row }: CellContext<Warehouse, unknown>) {
  const { t } = useTranslation();
  const { search, hash } = useLocation();
  const params = new URLSearchParams(search);
  params.delete(WAREHOUSE_NEW_PARAM);
  params.set(WAREHOUSE_EDIT_PARAM, row.original.id);
  return (
    <Link
      id={editWarehouseFocusId(row.original.id)}
      to={{ search: params.toString(), hash }}
      preventScrollReset
      aria-label={t('administration.warehouses.editNamed', { name: row.original.name })}
      className="inline-flex items-center gap-1.5 font-medium whitespace-nowrap text-info underline underline-offset-2"
    >
      <Pencil aria-hidden="true" className="size-3.5" />
      {t('administration.warehouses.editAction')}
    </Link>
  );
}

export function useWarehouseColumns(canWrite: boolean): DataColumn<Warehouse>[] {
  const { t } = useTranslation();
  return [
    {
      id: 'code',
      size: 120,
      header: t('administration.warehouses.columns.code'),
      cell: ({ row }) => (
        <span className="font-mono text-xs font-medium wrap-anywhere">{row.original.code}</span>
      ),
    },
    {
      id: 'name',
      size: 200,
      header: t('administration.warehouses.columns.name'),
      cell: ({ row }) => <span className="wrap-anywhere">{row.original.name}</span>,
    },
    {
      id: 'address',
      size: 250,
      header: t('administration.warehouses.columns.address'),
      cell: ({ row }) =>
        row.original.address ? (
          <span className="wrap-anywhere">{row.original.address}</span>
        ) : (
          <span className="text-text-muted">{t('administration.warehouses.noAddress')}</span>
        ),
    },
    {
      id: 'status',
      size: 120,
      header: t('administration.warehouses.columns.status'),
      cell: ({ row }) => <WarehouseStatusBadge status={row.original.status} />,
    },
    ...(canWrite
      ? [
          {
            id: 'actions',
            size: 100,
            header: t('administration.warehouses.columns.actions'),
            cell: EditWarehouseLink,
          },
        ]
      : []),
  ];
}
