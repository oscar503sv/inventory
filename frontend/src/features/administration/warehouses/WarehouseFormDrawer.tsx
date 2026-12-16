import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import { PageFallback } from '@/shared/components/page-fallback';
import { QueryError } from '@/shared/list/QueryError';

import { warehouseIdSchema } from './api';
import type { Warehouse } from './api';
import { WarehouseForm } from './WarehouseForm';
import type { WarehouseFormMode, WarehouseSaveAction } from './warehouse-form';
import { useWarehouseScope } from '@/shared/warehouse-scope/warehouse-scope-context';

interface WarehouseFormDrawerProps {
  mode: WarehouseFormMode | null;
  warehouseParam: string | null;
  canWrite: boolean;
  onClose: () => void;
  onSaved: (warehouse: Warehouse, action: WarehouseSaveAction) => void;
  restoreFocus: (editWarehouseId: string | null) => void;
}

export function WarehouseFormDrawer({
  mode,
  warehouseParam,
  canWrite,
  onClose,
  onSaved,
  restoreFocus,
}: WarehouseFormDrawerProps) {
  const { t } = useTranslation();
  const scope = useWarehouseScope();
  const titleRef = useRef<HTMLHeadingElement>(null);
  const [lastEditId, setLastEditId] = useState<string | null>(null);
  if (mode === 'edit' && warehouseParam !== null && warehouseParam !== lastEditId)
    setLastEditId(warehouseParam);
  if (mode === 'create' && lastEditId !== null) setLastEditId(null);
  const parsedId = warehouseIdSchema.safeParse(warehouseParam);
  const warehouse =
    mode === 'edit' && parsedId.success
      ? scope.warehouses.find(({ id }) => id === parsedId.data)
      : undefined;

  const title =
    mode === 'create'
      ? t('administration.warehouses.createTitle')
      : mode === 'edit'
        ? t('administration.warehouses.editTitle')
        : t('administration.warehouses.title');
  const description =
    mode === 'create'
      ? t('administration.warehouses.createDescription')
      : warehouse
        ? t('administration.warehouses.editDescription', { code: warehouse.code })
        : t('administration.warehouses.editDescriptionFallback');

  const notFound = (
    <p role="alert" className="px-4 pb-4 text-sm">
      {t('administration.warehouses.notFound')}
    </p>
  );

  let body;
  if (!canWrite) {
    body = (
      <p role="alert" className="px-4 pb-4 text-sm">
        {t('administration.warehouses.forbidden')}
      </p>
    );
  } else if (mode === 'create') {
    body = (
      <div className="px-4 pb-4">
        <WarehouseForm key="create" mode="create" onSaved={onSaved} onCancel={onClose} />
      </div>
    );
  } else if (mode === 'edit') {
    if (!parsedId.success) body = notFound;
    else if (scope.error && !warehouse)
      body = <QueryError error={scope.error} onRetry={scope.retry} />;
    else if (scope.isLoading)
      body = (
        <div className="px-4 pb-4">
          <PageFallback />
        </div>
      );
    else if (!warehouse) body = notFound;
    else
      body = (
        <div className="px-4 pb-4">
          <WarehouseForm
            key={warehouse.id}
            mode="edit"
            warehouse={warehouse}
            onSaved={onSaved}
            onCancel={onClose}
          />
        </div>
      );
  }

  return (
    <Sheet
      open={mode !== null}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <SheetContent
        closeLabel={t('common.close')}
        className="data-[side=right]:w-full data-[side=right]:sm:max-w-md overflow-y-auto motion-reduce:animate-none motion-reduce:transition-none"
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          titleRef.current?.focus();
        }}
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          restoreFocus(lastEditId);
        }}
      >
        <SheetHeader className="pr-14">
          <SheetTitle ref={titleRef} tabIndex={-1}>
            {title}
          </SheetTitle>
          <SheetDescription>{description}</SheetDescription>
        </SheetHeader>
        {body}
      </SheetContent>
    </Sheet>
  );
}
