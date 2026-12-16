import { useState } from 'react';
import { Check, Plus } from 'lucide-react';
import { m, useReducedMotion } from 'motion/react';
import { useTranslation } from 'react-i18next';
import { Link, useLocation } from 'react-router-dom';

import { Button } from '@/components/ui/button';
import { permissionCodes } from '@/shared/auth/permissions';
import { usePermissions } from '@/shared/auth/permissions-provider';
import { DataTable } from '@/shared/list/DataTable';
import { FILTER_INPUT_CLASS, FilterBar } from '@/shared/list/FilterBar';
import { Pagination } from '@/shared/list/Pagination';

import { WAREHOUSE_STATUSES } from '../warehouses/api';
import type { Warehouse } from '../warehouses/api';
import { useWarehouseFilters } from '../warehouses/use-warehouse-filters';
import { useWarehouseColumns } from '../warehouses/useWarehouseColumns';
import { WarehouseFormDrawer } from '../warehouses/WarehouseFormDrawer';
import {
  editWarehouseFocusId,
  NEW_WAREHOUSE_LINK_ID,
  WAREHOUSE_EDIT_PARAM,
  WAREHOUSE_NEW_PARAM,
} from '../warehouses/warehouse-routes';
import { useWarehouseScope } from '@/shared/warehouse-scope/warehouse-scope-context';
import type { WarehouseFormMode, WarehouseSaveAction } from '../warehouses/warehouse-form';

interface Notice {
  kind: 'created' | 'updated' | 'activated' | 'deactivated';
  code: string;
}

export default function WarehousesPage() {
  const { t, i18n } = useTranslation();
  const { hash } = useLocation();
  const scope = useWarehouseScope();
  const canWrite = usePermissions().includes(permissionCodes.warehousesManage);
  const reducedMotion = useReducedMotion();
  const {
    search,
    replace,
    paging,
    setPaging,
    setFilter,
    reset,
    q,
    status,
    queryInput,
    setQueryInput,
    debouncedQuery,
  } = useWarehouseFilters();
  const [notice, setNotice] = useState<Notice | null>(null);
  const columns = useWarehouseColumns(canWrite);

  const editParam = search.get(WAREHOUSE_EDIT_PARAM);
  const isNewOpen = search.get(WAREHOUSE_NEW_PARAM) === '1';
  const drawerMode: WarehouseFormMode | null = isNewOpen
    ? 'create'
    : editParam !== null
      ? 'edit'
      : null;

  const language = i18n.resolvedLanguage;
  const term = debouncedQuery.toLocaleLowerCase(language);
  const filtered = scope.warehouses.filter((warehouse) => {
    if (status && warehouse.status !== status) return false;
    if (!term) return true;
    return [warehouse.code, warehouse.name, warehouse.address].some((value) =>
      value.toLocaleLowerCase(language).includes(term),
    );
  });
  const total = filtered.length;
  const lastPage = Math.max(1, Math.ceil(total / paging.pageSize));
  const page = Math.min(paging.page, lastPage);
  const offset = (page - 1) * paging.pageSize;
  const rows = filtered.slice(offset, offset + paging.pageSize);
  const hasFilters = Boolean(q || status);

  const createParams = new URLSearchParams(search);
  createParams.delete(WAREHOUSE_EDIT_PARAM);
  createParams.set(WAREHOUSE_NEW_PARAM, '1');

  function closeDrawer() {
    replace({ [WAREHOUSE_NEW_PARAM]: undefined, [WAREHOUSE_EDIT_PARAM]: undefined });
  }

  function handleSaved(saved: Warehouse, action: WarehouseSaveAction) {
    const notices = {
      create: 'created',
      edit: 'updated',
      activate: 'activated',
      deactivate: 'deactivated',
    } as const;
    setNotice({ kind: notices[action], code: saved.code });
    closeDrawer();
  }

  function restoreFocus(editWarehouseId: string | null) {
    if (!canWrite) return;
    const editLink = editWarehouseId
      ? document.getElementById(editWarehouseFocusId(editWarehouseId))
      : null;
    const target =
      editLink ??
      document.getElementById(NEW_WAREHOUSE_LINK_ID) ??
      document.getElementById('warehouses-title');
    target?.focus();
  }

  const title = t('administration.warehouses.title');
  return (
    <section aria-labelledby="warehouses-title" className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 space-y-1">
          <h1 id="warehouses-title" tabIndex={-1} className="text-2xl font-semibold tracking-tight">
            {title}
          </h1>
          <p className="text-sm text-text-muted">{t('administration.warehouses.description')}</p>
        </div>
        {canWrite && (
          <Button asChild>
            <Link
              id={NEW_WAREHOUSE_LINK_ID}
              to={{ search: createParams.toString(), hash }}
              preventScrollReset
              onClick={() => setNotice(null)}
            >
              <Plus aria-hidden="true" />
              {t('administration.warehouses.newAction')}
            </Link>
          </Button>
        )}
      </div>
      {notice && (
        <m.div
          initial={reducedMotion ? false : { opacity: 0 }}
          animate={{ opacity: 1 }}
          className="flex items-center gap-2 rounded-lg border border-border bg-surface p-3"
        >
          <Check aria-hidden="true" className="size-4 shrink-0 text-success" />
          <p role="status" className="text-sm">
            {t(`administration.warehouses.notices.${notice.kind}`, { code: notice.code })}
          </p>
        </m.div>
      )}
      <FilterBar
        appliedCount={Number(Boolean(q)) + Number(Boolean(status))}
        onReset={() => reset()}
      >
        <label className="block min-w-0 space-y-1 text-sm font-medium">
          <span className="block">{t('administration.warehouses.filters.search')}</span>
          <input
            type="search"
            value={queryInput}
            placeholder={t('administration.warehouses.filters.searchPlaceholder')}
            onChange={(event) => setQueryInput(event.target.value)}
            className={FILTER_INPUT_CLASS}
          />
        </label>
        <label className="block min-w-0 space-y-1 text-sm font-medium">
          <span className="block">{t('administration.warehouses.filters.status')}</span>
          <select
            value={status ?? ''}
            onChange={(event) => setFilter('status', event.target.value || undefined)}
            className={FILTER_INPUT_CLASS}
          >
            <option value="">{t('administration.warehouses.filters.allStatuses')}</option>
            {WAREHOUSE_STATUSES.map((option) => (
              <option key={option} value={option}>
                {t(`administration.warehouses.statusFilter.${option}`)}
              </option>
            ))}
          </select>
        </label>
      </FilterBar>
      <div className="min-w-0 rounded-lg border border-border bg-surface">
        <DataTable
          caption={title}
          columns={columns}
          getRowId={(row) => row.id}
          state={
            scope.error
              ? { kind: 'error', error: scope.error, onRetry: scope.retry }
              : scope.isLoading
                ? { kind: 'loading', rowCount: 6 }
                : { kind: 'ready', rows }
          }
          emptyMessage={t(
            hasFilters
              ? 'administration.warehouses.emptyFiltered'
              : 'administration.warehouses.empty',
          )}
        />
        <div className="border-t border-border">
          <Pagination
            {...paging}
            page={page}
            total={scope.isLoading || scope.error ? undefined : total}
            onChange={setPaging}
          />
        </div>
      </div>
      <WarehouseFormDrawer
        mode={drawerMode}
        warehouseParam={editParam}
        canWrite={canWrite}
        onClose={closeDrawer}
        onSaved={handleSaved}
        restoreFocus={restoreFocus}
      />
    </section>
  );
}
