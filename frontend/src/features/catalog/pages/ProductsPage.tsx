import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link, useLocation } from 'react-router-dom';

import { Button } from '@/components/ui/button';
import { permissionCodes } from '@/shared/auth/permissions';
import { usePermissions } from '@/shared/auth/permissions-provider';
import { DataTable } from '@/shared/list/DataTable';
import { FILTER_INPUT_CLASS, FilterBar } from '@/shared/list/FilterBar';
import { Pagination } from '@/shared/list/Pagination';
import { QueryError } from '@/shared/list/QueryError';
import { productKeys } from '@/shared/query/product-keys';

import { listProducts } from '../api/catalog';
import type { Product } from '../api/catalog';
import { DeactivateProduct } from '../components/DeactivateProduct';
import { useProductReferences } from '../hooks/use-catalog-queries';
import { useProductFilters } from '../hooks/use-product-filters';
import { useProductColumns } from '../hooks/useProductColumns';
import { NEW_PRODUCT_ROUTE } from '../types/catalog-routes';

export default function ProductsPage() {
  const { t } = useTranslation();
  const filters = useProductFilters();
  const { paging, term, status } = filters;
  const { search, state } = useLocation();
  const permissions = usePermissions();
  const [deactivation, setDeactivation] = useState<Product>();
  const [notice, setNotice] = useState<'deactivated' | undefined>();
  const canCreate = permissions.includes(permissionCodes.productsCreate);
  const canDeactivate = permissions.includes(permissionCodes.productsDelete);
  const request = { ...paging, search: term, isActive: status ? status === 'true' : undefined };
  const query = useQuery({
    queryKey: [...productKeys.lists, request],
    queryFn: ({ signal }) => listProducts(request, signal),
    retry: false,
  });
  const references = useProductReferences();
  const failedReference = Object.values(references).find((reference) => reference.isError);
  const columns = useProductColumns(references, setDeactivation);
  const title = t('catalog.products.title');
  const routeNotice: unknown = state?.catalogNotice;
  const message =
    notice ?? (routeNotice === 'created' || routeNotice === 'updated' ? routeNotice : undefined);

  return (
    <section className="min-w-0 space-y-4" aria-labelledby="products-title">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 id="products-title" tabIndex={-1} className="text-2xl font-semibold tracking-tight">
          {title}
        </h1>
        {canCreate && (
          <Button asChild>
            <Link to={{ pathname: NEW_PRODUCT_ROUTE, search }}>
              <Plus aria-hidden="true" />
              {t('catalog.products.create')}
            </Link>
          </Button>
        )}
      </div>
      {message && (
        <p role="status" className="text-sm font-medium">
          {t(`catalog.products.${message}`)}
        </p>
      )}
      <FilterBar
        appliedCount={Number(Boolean(term)) + Number(Boolean(status))}
        onReset={filters.reset}
      >
        <label className="block min-w-0 space-y-1 text-sm font-medium">
          <span>{t('catalog.products.search')}</span>
          <input
            type="search"
            autoComplete="off"
            value={filters.draft}
            onChange={(event) => filters.setDraft(event.target.value)}
            className={FILTER_INPUT_CLASS}
          />
        </label>
        <label className="block min-w-0 space-y-1 text-sm font-medium">
          <span>{t('catalog.fields.status')}</span>
          <select
            value={status}
            onChange={(event) => filters.setFilter('isActive', event.target.value)}
            className={FILTER_INPUT_CLASS}
          >
            <option value="">{t('catalog.status.all')}</option>
            <option value="true">{t('catalog.status.active')}</option>
            <option value="false">{t('catalog.status.inactive')}</option>
          </select>
        </label>
      </FilterBar>
      <div className="min-w-0 rounded-lg border border-border bg-surface">
        {query.isSuccess && failedReference && (
          <QueryError
            error={failedReference.error}
            onRetry={() => void failedReference.refetch()}
          />
        )}
        <DataTable
          caption={title}
          columns={columns}
          getRowId={(product) => product.id}
          state={
            query.isError
              ? { kind: 'error', error: query.error, onRetry: () => void query.refetch() }
              : query.isPending
                ? { kind: 'loading', rowCount: paging.pageSize }
                : { kind: 'ready', rows: query.data.items }
          }
          emptyMessage={t('catalog.products.empty')}
        />
        <div className="border-t border-border">
          <Pagination {...paging} total={query.data?.totalCount} onChange={filters.setPaging} />
        </div>
      </div>
      {canDeactivate && deactivation && (
        <DeactivateProduct
          product={deactivation}
          onClose={() => setDeactivation(undefined)}
          onSuccess={() => {
            setDeactivation(undefined);
            setNotice('deactivated');
          }}
        />
      )}
    </section>
  );
}
