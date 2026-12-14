import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';

import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';

import { SidebarBrand } from './sidebar-brand';
import { SidebarNav } from './sidebar-nav';
import { WarehouseSelector } from './warehouse-selector';

interface MobileNavProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function MobileNav({ open, onOpenChange }: MobileNavProps) {
  const { t } = useTranslation();
  const openerRef = useRef<HTMLElement | null>(null);

  // The sheet is controlled without a trigger, so Radix cannot restore focus on its own.
  useEffect(() => {
    if (open && document.activeElement instanceof HTMLElement) {
      openerRef.current = document.activeElement;
    }
  }, [open]);

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="left"
        className="gap-0 p-0 data-[side=left]:w-(--mobile-drawer-width) data-[side=left]:max-w-[85vw] data-[side=left]:sm:max-w-[85vw]"
        closeLabel={t('common.close')}
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          openerRef.current?.focus();
        }}
      >
        <SheetHeader className="sr-only">
          <SheetTitle>{t('nav.mobileTitle')}</SheetTitle>
          <SheetDescription>{t('nav.mobileDescription')}</SheetDescription>
        </SheetHeader>
        <SidebarBrand collapsed={false} />
        <div className="px-3 py-2">
          <WarehouseSelector />
        </div>
        <SidebarNav collapsed={false} onNavigate={() => onOpenChange(false)} />
      </SheetContent>
    </Sheet>
  );
}
