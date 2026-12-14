import { Plus } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';

import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { usePermissions } from '@/shared/auth/permissions-provider';

import { MOVEMENT_FORM_TYPES, MOVEMENT_FORMS, MOVEMENTS_PATH } from '../types/movement-form-routes';

export function NewMovementMenu() {
  const { t } = useTranslation();
  const permissions = usePermissions();
  const available = MOVEMENT_FORM_TYPES.filter((kind) =>
    permissions.includes(MOVEMENT_FORMS[kind].permission),
  );
  if (!available.length) return null;

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button type="button">
          <Plus aria-hidden="true" />
          {t('inventory.write.newMovement')}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        {available.map((kind) => (
          <DropdownMenuItem asChild key={kind}>
            <Link to={MOVEMENTS_PATH + '/' + MOVEMENT_FORMS[kind].slug}>
              {t(`inventory.write.titles.${kind}`)}
            </Link>
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
