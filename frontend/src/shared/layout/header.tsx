import { Menu } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import { Button } from '@/components/ui/button';
import { Separator } from '@/components/ui/separator';

import { AccountMenu } from './account-menu';
import { Breadcrumbs } from './breadcrumbs';
import { LanguageSelector } from './language-selector';
import { ThemeToggle } from './theme-toggle';
import { WarehouseSelector } from './warehouse-selector';

export function Header({ onOpenMenu }: { onOpenMenu: () => void }) {
  const { t } = useTranslation();

  return (
    <header className="sticky top-0 z-30 flex h-(--header-height) shrink-0 items-center gap-2 border-b border-border bg-surface px-3 md:px-4">
      <Button
        type="button"
        variant="ghost"
        size="icon-sm"
        className="md:hidden"
        onClick={onOpenMenu}
        aria-label={t('nav.openMenu')}
      >
        <Menu aria-hidden="true" className="size-4" />
      </Button>
      <Breadcrumbs />
      <div className="ml-auto flex items-center gap-1">
        <div className="hidden md:block">
          <WarehouseSelector />
        </div>
        <Separator orientation="vertical" className="mx-1 hidden h-5 sm:block" />
        <LanguageSelector />
        <ThemeToggle />
        <AccountMenu />
      </div>
    </header>
  );
}
