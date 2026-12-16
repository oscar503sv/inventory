import { useEffect, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { UseFormReturn } from 'react-hook-form';

import { classifyApiFailure } from '@/shared/api/api-failure';
import { productKeys } from '@/shared/query/product-keys';

import { createProduct, getProduct, updateProduct } from '../api/catalog';
import type { Product } from '../api/catalog';
import type { ProductFormValues } from '../types/catalog-forms';
import { useInvalidateCatalog } from './use-catalog-queries';

export function useProductSubmission(
  initialProduct: Product | undefined,
  form: UseFormReturn<ProductFormValues>,
  onSaved: () => void,
  onError: (error: unknown) => void,
) {
  const client = useQueryClient();
  const invalidate = useInvalidateCatalog();
  // A background refetch must not change the version associated with the draft.
  const [product, setProduct] = useState(initialProduct);
  const [hasConflict, setHasConflict] = useState(false);

  const mutation = useMutation({
    mutationFn: ({ sku, code, minimumStock, ...fields }: ProductFormValues) => {
      const body = { ...fields, minimumStock: Number(minimumStock.replace(',', '.')) };
      return product
        ? updateProduct(product.id, { ...body, version: product.version })
        : createProduct({ ...body, sku, code });
    },
    onSuccess: () => invalidate(),
  });

  const reload = useMutation({
    mutationFn: (id: string) => getProduct(id),
    onSuccess: (latest) => {
      client.setQueryData([...productKeys.editor, latest.id], latest);
      setProduct(latest);
      form.reset({ ...latest, minimumStock: String(latest.minimumStock) });
      setHasConflict(false);
    },
  });

  useEffect(() => {
    if (reload.isSuccess) form.setFocus('name');
  }, [form, reload.isSuccess]);

  async function save(values: ProductFormValues) {
    if (hasConflict) return;
    try {
      await mutation.mutateAsync(values);
      onSaved();
    } catch (error) {
      if (product && classifyApiFailure(error) === 'concurrency') setHasConflict(true);
      else onError(error);
    }
  }

  return { save, reload, hasConflict };
}
