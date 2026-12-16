import { CircleCheck, CircleMinus } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link, useLocation } from 'react-router-dom';

import { Button } from '@/components/ui/button';
import { permissionCodes } from '@/shared/auth/permissions';
import { usePermissions } from '@/shared/auth/permissions-provider';
import type { DataColumn } from '@/shared/list/DataTable';

import type { Product } from '../api/catalog';
import { PRODUCTS_ROUTE } from '../types/catalog-routes';
import { PRODUCT_REFERENCES } from '../types/product-references';
import type { useProductReferences } from './use-catalog-queries';

export function useProductColumns(
  references: ReturnType<typeof useProductReferences>,
  onDeactivate: (product: Product) => void,
) {
  const { t, i18n } = useTranslation();
  const { search } = useLocation();
  const permissions = usePermissions();
  const canEdit = permissions.includes(permissionCodes.productsUpdate);
  const canDeactivate = permissions.includes(permissionCodes.productsDelete);
  const quantity = new Intl.NumberFormat(i18n.resolvedLanguage, { maximumFractionDigits: 4 });
  const columns: DataColumn<Product>[] = [
    {
      id: 'name',
      size: 220,
      header: t('catalog.fields.name'),
      cell: ({ row: { original } }) => (
        <div className="max-w-64 space-y-0.5 wrap-anywhere">
          <span className="block font-medium">{original.name}</span>
          <span className="block text-xs text-text-muted">
            {t('catalog.products.skuValue', { sku: original.sku })}
          </span>
          <span className="block text-xs text-text-muted">
            {t('catalog.products.codeValue', { code: original.code })}
          </span>
        </div>
      ),
    },
    ...PRODUCT_REFERENCES.map(([key, label, kind]): DataColumn<Product> => {
      const reference = references[kind];
      const names = new Map(reference.data?.map(({ id, name }) => [id, name]));
      return {
        id: key,
        size: 130,
        header: t(`catalog.fields.${label}`),
        cell: ({ row: { original } }) => (
          <span className="block max-w-40 wrap-anywhere">
            {names.get(original[key]) ??
              t(reference.isPending ? 'common.loading' : 'catalog.fields.unavailable')}
          </span>
        ),
      };
    }),
    {
      id: 'minimumStock',
      size: 135,
      meta: { isNumeric: true },
      header: t('catalog.fields.minimumStock'),
      cell: ({ row }) => quantity.format(row.original.minimumStock),
    },
    {
      id: 'status',
      size: 108,
      header: t('catalog.fields.status'),
      cell: ({ row }) => {
        const isActive = row.original.isActive;
        const Icon = isActive ? CircleCheck : CircleMinus;
        return (
          <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-surface-muted px-2 py-1 text-xs font-medium whitespace-nowrap">
            <Icon aria-hidden="true" className="size-3.5" />
            {t(isActive ? 'catalog.status.active' : 'catalog.status.inactive')}
          </span>
        );
      },
    },
  ];
  if (canEdit || canDeactivate) {
    columns.push({
      id: 'actions',
      size: 170,
      header: t('catalog.fields.actions'),
      cell: ({ row: { original } }) => (
        <div className="flex items-center gap-1.5">
          {canEdit && (
            <Button variant="outline" size="sm" asChild>
              <Link
                to={{ pathname: PRODUCTS_ROUTE + '/' + original.id + '/edit', search }}
                aria-label={t('catalog.products.editNamed', { name: original.name })}
              >
                {t('catalog.actions.edit')}
              </Link>
            </Button>
          )}
          {canDeactivate && original.isActive && (
            <Button
              size="sm"
              variant="ghost"
              type="button"
              aria-label={t('catalog.products.deactivateNamed', { name: original.name })}
              onClick={() => onDeactivate(original)}
            >
              {t('catalog.products.deactivate')}
            </Button>
          )}
        </div>
      ),
    });
  }

  return columns;
}
