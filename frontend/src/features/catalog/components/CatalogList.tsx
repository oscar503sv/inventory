import { useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import { Button } from '@/components/ui/button';
import { permissionCodes } from '@/shared/auth/permissions';
import { usePermissions } from '@/shared/auth/permissions-provider';
import { DataTable } from '@/shared/list/DataTable';
import type { DataColumn } from '@/shared/list/DataTable';

import type { CatalogItem, CatalogKind } from '../api/catalog';
import { catalogQuery } from '../hooks/use-catalog-queries';
import { CatalogCreateForm } from './CatalogCreateForm';

export function CatalogList({ kind }: { kind: CatalogKind }) {
  const { t } = useTranslation();
  const canCreate = usePermissions().includes(permissionCodes.productsCreate);
  const query = useQuery(catalogQuery(kind));
  const trigger = useRef<HTMLButtonElement>(null);
  const [isCreating, setIsCreating] = useState(false);
  const [hasCreated, setHasCreated] = useState(false);
  const title = t(`catalog.${kind}.title`);
  const columns: DataColumn<CatalogItem>[] = [
    {
      id: 'name',
      size: 180,
      header: t('catalog.fields.name'),
      cell: ({ row }) => (
        <span className="block max-w-48 font-medium wrap-anywhere">{row.original.name}</span>
      ),
    },
    {
      id: 'detail',
      size: kind === 'units' ? 120 : 260,
      header: t(kind === 'units' ? 'catalog.fields.code' : 'catalog.fields.description'),
      cell: ({ row: { original } }) => (
        <span className="block max-w-96 wrap-anywhere">
          {'code' in original ? original.code : original.description}
        </span>
      ),
    },
  ];

  function handleClose() {
    setIsCreating(false);
    trigger.current?.focus();
  }

  return (
    <section aria-labelledby="catalog-title" className="min-w-0 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 id="catalog-title" className="text-2xl font-semibold tracking-tight">
          {title}
        </h1>
        {canCreate && (
          <Button
            ref={trigger}
            type="button"
            aria-expanded={isCreating}
            aria-disabled={isCreating}
            onClick={() => {
              if (isCreating) return;
              setHasCreated(false);
              setIsCreating(true);
            }}
          >
            <Plus aria-hidden="true" />
            {t(`catalog.${kind}.create`)}
          </Button>
        )}
      </div>
      {canCreate && isCreating && (
        <CatalogCreateForm
          kind={kind}
          onCancel={handleClose}
          onCreated={() => {
            setHasCreated(true);
            handleClose();
          }}
        />
      )}
      {hasCreated && (
        <p role="status" className="text-sm font-medium">
          {t(`catalog.${kind}.created`)}
        </p>
      )}
      <div className="min-w-0 rounded-lg border border-border bg-surface">
        <DataTable
          caption={title}
          columns={columns}
          getRowId={(item) => item.id}
          emptyMessage={t(`catalog.${kind}.empty`)}
          state={
            query.isError
              ? { kind: 'error', error: query.error, onRetry: () => void query.refetch() }
              : query.isPending
                ? { kind: 'loading', rowCount: 5 }
                : { kind: 'ready', rows: query.data }
          }
        />
      </div>
    </section>
  );
}
