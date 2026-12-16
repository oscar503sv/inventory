import { AlertDialog } from 'radix-ui';
import { useTranslation } from 'react-i18next';

import { Button } from '@/components/ui/button';

import type { Warehouse, WarehouseStatusAction } from './api';

export function WarehouseStatusButton({
  warehouse,
  isDisabled,
  onChangeStatus,
}: {
  warehouse: Warehouse;
  isDisabled: boolean;
  onChangeStatus: (action: WarehouseStatusAction) => void;
}) {
  const { t } = useTranslation();
  if (warehouse.status === 'Inactive') {
    return (
      <Button
        type="button"
        variant="outline"
        disabled={isDisabled}
        onClick={() => onChangeStatus('activate')}
      >
        {t('administration.warehouses.activate')}
      </Button>
    );
  }

  return (
    <AlertDialog.Root>
      <AlertDialog.Trigger asChild>
        <Button type="button" variant="outline" disabled={isDisabled}>
          {t('administration.warehouses.deactivate')}
        </Button>
      </AlertDialog.Trigger>
      <AlertDialog.Portal>
        <AlertDialog.Overlay className="fixed inset-0 z-50 bg-black/50" />
        <AlertDialog.Content className="fixed top-1/2 left-1/2 z-50 w-[calc(100%-2rem)] max-w-md -translate-1/2 space-y-4 rounded-lg border border-border bg-surface p-5 shadow-lg">
          <AlertDialog.Title className="text-lg font-semibold">
            {t('administration.warehouses.deactivateTitle', { name: warehouse.name })}
          </AlertDialog.Title>
          <AlertDialog.Description className="text-sm text-text-muted">
            {t('administration.warehouses.deactivateDescription')}
          </AlertDialog.Description>
          <div className="flex flex-wrap justify-end gap-2">
            <AlertDialog.Cancel asChild>
              <Button type="button" variant="outline">
                {t('administration.warehouses.cancel')}
              </Button>
            </AlertDialog.Cancel>
            <AlertDialog.Action asChild>
              <Button
                type="button"
                variant="destructive"
                onClick={() => onChangeStatus('deactivate')}
              >
                {t('administration.warehouses.deactivate')}
              </Button>
            </AlertDialog.Action>
          </div>
        </AlertDialog.Content>
      </AlertDialog.Portal>
    </AlertDialog.Root>
  );
}
