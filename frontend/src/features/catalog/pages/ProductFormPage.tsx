import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Link, useLocation, useParams } from 'react-router-dom';

import { NotFoundPage } from '@/app/not-found-page';
import { Button } from '@/components/ui/button';
import { PageFallback } from '@/shared/components/page-fallback';
import { usePageTitle } from '@/shared/components/use-page-title';
import { QueryError } from '@/shared/list/QueryError';
import { productKeys } from '@/shared/query/product-keys';

import { catalogId, getProduct } from '../api/catalog';
import { ProductForm } from '../components/ProductForm';
import { useProductReferences } from '../hooks/use-catalog-queries';
import { PRODUCTS_ROUTE } from '../types/catalog-routes';

function ProductEditor({ id }: { id?: string }) {
  const { t } = useTranslation();
  const { search } = useLocation();
  const title = t(id ? 'catalog.products.edit' : 'catalog.products.create');
  usePageTitle(title);
  const product = useQuery({
    queryKey: [...productKeys.editor, id],
    queryFn: ({ signal }) => getProduct(id ?? '', signal),
    enabled: Boolean(id),
    staleTime: 0,
    retry: false,
  });
  const references = useProductReferences();
  const failed = [...(id ? [product] : []), ...Object.values(references)].find(
    (query) => query.isError && query.data === undefined,
  );
  const isLoading =
    (Boolean(id) && product.isPending) ||
    Object.values(references).some((query) => query.isPending);

  return (
    <section className="space-y-4" aria-labelledby="product-form-title">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 id="product-form-title" className="text-2xl font-semibold tracking-tight">
          {title}
        </h1>
        <Button variant="outline" asChild>
          <Link to={{ pathname: PRODUCTS_ROUTE, search }}>{t('catalog.products.back')}</Link>
        </Button>
      </div>
      {failed ? (
        <QueryError error={failed.error} onRetry={() => void failed.refetch()} />
      ) : isLoading ? (
        <PageFallback />
      ) : (
        <ProductForm key={id ?? 'new'} product={product.data} references={references} />
      )}
    </section>
  );
}

export default function ProductFormPage({ isEditing = false }: { isEditing?: boolean }) {
  const { productId } = useParams();
  if (isEditing && !catalogId.safeParse(productId).success) return <NotFoundPage />;
  return <ProductEditor key={productId ?? 'new'} id={productId} />;
}
