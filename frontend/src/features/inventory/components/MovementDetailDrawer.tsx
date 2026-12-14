import { useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';

import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import { useWarehouseScope } from '@/features/administration/warehouses/warehouse-scope-context';
import { ApiError } from '@/shared/api/api-error';
import { PageFallback } from '@/shared/components/page-fallback';
import { DataTable } from '@/shared/list/DataTable';
import type { DataColumn } from '@/shared/list/DataTable';
import { Pagination } from '@/shared/list/Pagination';
import type { Paging } from '@/shared/list/paging';
import { QueryError } from '@/shared/list/QueryError';

import { getMovement, inventoryId } from '../api/inventory';
import type { MovementDetail } from '../api/inventory';
import { useInventoryFormat } from '../hooks/use-inventory-format';
import { useProductLookup } from '../hooks/use-product-lookup';
import { MovementTypeBadge } from './MovementTypeBadge';

export function MovementDetailDrawer({
  id,
  onClose,
  restoreFocus,
}: {
  id: string | null;
  onClose: () => void;
  restoreFocus: (movementId: string | null) => void;
}) {
  const { t } = useTranslation();
  const title = useRef<HTMLHeadingElement>(null);
  const [lastId, setLastId] = useState(id);
  if (id !== null && lastId !== id) setLastId(id);
  const displayId = id ?? lastId;
  const parsed = inventoryId.safeParse(displayId);
  const detail = useQuery({
    queryKey: ['inventory', 'movement', parsed.data],
    queryFn: ({ signal }) => getMovement(parsed.data ?? '', signal),
    enabled: Boolean(id) && parsed.success,
    retry: false,
  });

  return (
    <Sheet
      open={id !== null}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <SheetContent
        closeLabel={t('common.close')}
        className="data-[side=right]:w-full data-[side=right]:sm:max-w-2xl overflow-y-auto motion-reduce:animate-none motion-reduce:transition-none"
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          title.current?.focus();
        }}
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          restoreFocus(displayId);
        }}
      >
        <SheetHeader className="pr-14">
          <SheetTitle ref={title} tabIndex={-1}>
            {t('inventory.detail.title')}
          </SheetTitle>
          <SheetDescription>
            {detail.data?.movementNumber ?? t('inventory.detail.description')}
          </SheetDescription>
        </SheetHeader>
        {!parsed.success || (detail.error instanceof ApiError && detail.error.status === 404) ? (
          <p role="alert" className="px-4">
            {t('inventory.detail.notFound')}
          </p>
        ) : detail.isError ? (
          <QueryError error={detail.error} onRetry={() => void detail.refetch()} />
        ) : detail.data ? (
          <MovementDetailBody key={detail.data.id} movement={detail.data} />
        ) : (
          <div className="px-4">
            <PageFallback />
          </div>
        )}
      </SheetContent>
    </Sheet>
  );
}

function MovementDetailBody({ movement }: { movement: MovementDetail }) {
  const { t } = useTranslation();
  const format = useInventoryFormat();
  const { warehouses } = useWarehouseScope();
  const warehouseName = (id: string) => warehouses.find((item) => item.id === id)?.name ?? id;
  const [paging, setPaging] = useState<Paging>({ page: 1, pageSize: 20 });
  const offset = (paging.page - 1) * paging.pageSize;
  const lines = movement.lines.slice(offset, offset + paging.pageSize);
  const lookup = useProductLookup(lines.map((line) => line.productId));
  const columns: DataColumn<MovementDetail['lines'][number]>[] = [
    {
      id: 'product',
      size: 230,
      header: t('inventory.fields.product'),
      cell: ({ row }) => (
        <span className="wrap-anywhere">
          {lookup.products.get(row.original.productId)?.name ?? row.original.productId}
        </span>
      ),
    },
    {
      id: 'quantity',
      size: 110,
      header: t('inventory.fields.quantity'),
      meta: { isNumeric: true },
      cell: ({ row }) => format.quantity(row.original.quantity),
    },
    {
      id: 'unitCost',
      size: 110,
      header: t('inventory.fields.unitCost'),
      meta: { isNumeric: true },
      cell: ({ row }) => format.formatCurrency(row.original.unitCost),
    },
  ];

  return (
    <div className="space-y-4 px-4 pb-4">
      <dl className="grid grid-cols-2 gap-3 rounded-lg border border-border p-3">
        <div>
          <dt className="text-text-muted">{t('inventory.fields.type')}</dt>
          <dd>
            <MovementTypeBadge type={movement.movementType} />
          </dd>
        </div>
        <div>
          <dt className="text-text-muted">{t('inventory.fields.date')}</dt>
          <dd>
            <time dateTime={movement.createdAtUtc}>{format.date(movement.createdAtUtc)}</time>
          </dd>
        </div>
        <div>
          <dt className="text-text-muted">
            {t(
              movement.destinationWarehouseId
                ? 'inventory.fields.origin'
                : 'inventory.fields.warehouse',
            )}
          </dt>
          <dd className="wrap-anywhere">{warehouseName(movement.warehouseId)}</dd>
        </div>
        {movement.destinationWarehouseId && (
          <div>
            <dt className="text-text-muted">{t('inventory.fields.destination')}</dt>
            <dd className="wrap-anywhere">{warehouseName(movement.destinationWarehouseId)}</dd>
          </div>
        )}
        {movement.notes && (
          <div className="col-span-full">
            <dt className="text-text-muted">{t('inventory.fields.notes')}</dt>
            <dd className="wrap-anywhere whitespace-pre-wrap">{movement.notes}</dd>
          </div>
        )}
      </dl>
      <div className="rounded-lg border border-border bg-surface">
        {lookup.error && <QueryError error={lookup.error} onRetry={lookup.retry} />}
        <DataTable
          caption={t('inventory.fields.lines')}
          columns={columns}
          getRowId={(line, index) => line.productId + '-' + (offset + index)}
          state={{ kind: 'ready', rows: lines }}
          emptyMessage={t('inventory.detail.empty')}
        />
        {movement.lines.length > 20 && (
          <Pagination {...paging} total={movement.lines.length} onChange={setPaging} />
        )}
      </div>
    </div>
  );
}
