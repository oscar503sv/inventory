import { useRef } from 'react';
import { useMutation } from '@tanstack/react-query';
import { AlertDialog } from 'radix-ui';
import { useTranslation } from 'react-i18next';

import { Button } from '@/components/ui/button';
import { useApiErrorMessage } from '@/shared/api/use-api-error-message';

import { deactivateProduct } from '../api/catalog';
import type { Product } from '../api/catalog';
import { useInvalidateCatalog } from '../hooks/use-catalog-queries';

export function DeactivateProduct({
  product,
  onClose,
  onSuccess,
}: {
  product: Product;
  onClose: () => void;
  onSuccess: () => void;
}) {
  const { t } = useTranslation();
  const message = useApiErrorMessage();
  const invalidate = useInvalidateCatalog();
  const previousFocus = useRef(document.activeElement);
  const mutation = useMutation({
    mutationFn: () => deactivateProduct(product.id),
    onSuccess: async () => {
      await invalidate();
      onSuccess();
    },
  });

  return (
    <AlertDialog.Root open onOpenChange={(open) => !open && !mutation.isPending && onClose()}>
      <AlertDialog.Portal>
        <AlertDialog.Overlay className="fixed inset-0 z-50 bg-black/50" />
        <AlertDialog.Content
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            const previous = previousFocus.current;
            if (previous instanceof HTMLElement && previous.isConnected) previous.focus();
            else document.getElementById('products-title')?.focus();
          }}
          className="fixed top-1/2 left-1/2 z-50 w-[calc(100%-2rem)] max-w-md -translate-1/2 space-y-4 rounded-lg border border-border bg-surface p-5 shadow-lg"
        >
          <AlertDialog.Title className="text-lg font-semibold">
            {t('catalog.products.deactivate')}
          </AlertDialog.Title>
          <AlertDialog.Description className="text-sm wrap-anywhere text-text-muted">
            {t('catalog.products.confirmDeactivate', { name: product.name })}
          </AlertDialog.Description>
          {mutation.isError && (
            <p role="alert" className="text-sm text-destructive">
              {message(mutation.error)}
            </p>
          )}
          <div className="flex flex-wrap justify-end gap-2">
            <AlertDialog.Cancel asChild>
              <Button type="button" variant="outline" disabled={mutation.isPending}>
                {t('catalog.actions.cancel')}
              </Button>
            </AlertDialog.Cancel>
            <Button type="button" disabled={mutation.isPending} onClick={() => mutation.mutate()}>
              {t(mutation.isPending ? 'catalog.actions.saving' : 'catalog.products.deactivate')}
            </Button>
          </div>
        </AlertDialog.Content>
      </AlertDialog.Portal>
    </AlertDialog.Root>
  );
}
