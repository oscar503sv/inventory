import { useState } from 'react';
import { useInfiniteQuery, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';

import { MAX_PAGE } from '@/shared/list/paging';
import { SearchPicker } from '@/shared/list/SearchPicker';
import type { PickerFieldProps } from '@/shared/list/SearchPicker';
import { useDebouncedValue } from '@/shared/list/use-debounced-value';
import { productKeys } from '@/shared/query/product-keys';

import { getProducts } from '../api/inventory';
import { productQuery, useCanReadProducts } from '../hooks/use-product-lookup';
import { ProductIdFilter } from './ProductIdFilter';

export function ProductFilter({
  id,
  isRequired,
  onChange,
  isActive,
  label,
  ...pickerField
}: PickerFieldProps & {
  isActive?: boolean;
  label?: string;
  id?: string;
  isRequired?: boolean;
  onChange: (id?: string) => void;
}) {
  const { t } = useTranslation();
  const canRead = useCanReadProducts();
  const client = useQueryClient();
  const [query, setQuery] = useState('');
  const [isOpen, setIsOpen] = useState(false);
  const term = useDebouncedValue(query.trim());
  const selected = useQuery({ ...productQuery(id ?? ''), enabled: canRead && Boolean(id) });
  const search = useInfiniteQuery({
    queryKey: [...productKeys.search, term, isActive],
    queryFn: ({ pageParam, signal }) => getProducts(term, pageParam, 20, signal, isActive),
    initialPageParam: 1,
    getNextPageParam: (last) =>
      last.page < Math.min(last.totalPages, MAX_PAGE) ? last.page + 1 : undefined,
    enabled: canRead && isOpen,
    retry: false,
  });

  if (!canRead) return <ProductIdFilter key={id ?? ''} id={id} onChange={onChange} />;

  const items = new Map(
    search.data?.pages.flatMap((page) => page.items.map((item) => [item.id, item])),
  );
  return (
    <SearchPicker
      {...pickerField}
      label={label ?? t('inventory.fields.product')}
      placeholder={t(
        isRequired ? 'inventory.filters.chooseProduct' : 'inventory.filters.allProducts',
      )}
      value={id ? { id, label: selected.data?.name ?? id } : undefined}
      options={
        term === query.trim()
          ? [...items.values()].map((item) => ({
              id: item.id,
              label: t('inventory.fields.productOption', { name: item.name, sku: item.sku }),
            }))
          : []
      }
      query={query}
      onQuery={(value) => setQuery(value.slice(0, 100))}
      onOpenChange={setIsOpen}
      onChange={(item) => {
        const product = item && items.get(item.id);
        if (product) client.setQueryData(productQuery(product.id).queryKey, product);
        onChange(item?.id);
      }}
      isLoading={search.isPending || term !== query.trim()}
      error={search.error || selected.error}
      onRetry={() => {
        if (search.error) void search.refetch();
        if (selected.error) void selected.refetch();
      }}
      onMore={
        search.hasNextPage && term === query.trim() ? () => void search.fetchNextPage() : undefined
      }
      isLoadingMore={search.isFetchingNextPage}
    />
  );
}
