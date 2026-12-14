import { Boxes } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import { cn } from '@/lib/utils';

export function SidebarBrand({ collapsed }: { collapsed: boolean }) {
  const { t } = useTranslation();

  return (
    <div
      className={cn(
        'flex h-(--header-height) shrink-0 items-center gap-2 border-b border-border px-3',
        collapsed && 'justify-center px-0',
      )}
    >
      <span
        aria-hidden="true"
        className="grid size-7 shrink-0 place-items-center rounded-md bg-accent text-accent-contrast"
      >
        <Boxes className="size-4" />
      </span>
      <span className={cn('truncate text-sm font-semibold tracking-tight', collapsed && 'sr-only')}>
        {t('common.appName')}
      </span>
    </div>
  );
}
