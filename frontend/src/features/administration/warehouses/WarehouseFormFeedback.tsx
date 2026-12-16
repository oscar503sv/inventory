import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';

import { permissionCodes } from '@/shared/auth/permissions';
import { usePermissions } from '@/shared/auth/permissions-provider';

import type { WarehouseFeedback } from './useWarehouseSubmission';

export function WarehouseFormFeedback({ feedback }: { feedback: WarehouseFeedback }) {
  const { t } = useTranslation();
  const canReadStock = usePermissions().includes(permissionCodes.inventoryRead);
  const alertRef = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    if (!feedback.focusField) alertRef.current?.focus();
  }, [feedback]);

  function message() {
    switch (feedback.kind) {
      case 'validation':
      case 'duplicate':
      case 'conflict':
      case 'forbidden':
      case 'notFound':
      case 'warehouseHasStock':
        return t(`administration.warehouses.errors.${feedback.kind}`);
      case 'rateLimit':
        return t('administration.warehouses.errors.rateLimit', {
          seconds: feedback.retryAfter ?? 0,
        });
      case 'network':
        return t('errors.network');
      case 'invalidResponse':
        return t('errors.invalidResponse');
      case 'unauthorized':
        return t('errors.status.unauthorized');
      case 'serverError':
        return t('errors.status.serverError');
      default:
        return t('errors.unknown');
    }
  }

  return (
    <div className="space-y-2 rounded-md border border-destructive p-3 text-sm">
      <p ref={alertRef} role="alert" tabIndex={-1} className="text-destructive">
        {message()}
      </p>
      {feedback.kind === 'warehouseHasStock' && feedback.warehouseId && canReadStock && (
        <Link
          className="font-medium underline"
          to={'/inventory/stock?' + new URLSearchParams({ warehouseId: feedback.warehouseId })}
        >
          {t('administration.warehouses.viewStock')}
        </Link>
      )}
    </div>
  );
}
