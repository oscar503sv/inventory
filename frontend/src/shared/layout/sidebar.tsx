import { PanelLeftClose, PanelLeftOpen } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

import { SidebarBrand } from './sidebar-brand';
import { SidebarNav } from './sidebar-nav';

interface SidebarProps {
  collapsed: boolean;
  onToggle: () => void;
}

export function Sidebar({ collapsed, onToggle }: SidebarProps) {
  const { t } = useTranslation();
  const label = collapsed ? t('nav.expand') : t('nav.collapse');

  return (
    <aside
      style={{ width: collapsed ? 'var(--sidebar-width-collapsed)' : 'var(--sidebar-width)' }}
      className="sticky top-0 hidden h-dvh shrink-0 flex-col border-r border-border bg-surface transition-[width] duration-(--duration-normal) ease-(--ease-standard) md:flex"
    >
      <SidebarBrand collapsed={collapsed} />
      <SidebarNav collapsed={collapsed} />
      <div className="border-t border-border p-2">
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={onToggle}
          aria-label={label}
          className={cn(
            'w-full justify-start gap-2 text-text-muted hover:text-text',
            collapsed && 'justify-center',
          )}
        >
          {collapsed ? (
            <PanelLeftOpen aria-hidden="true" className="size-4" />
          ) : (
            <PanelLeftClose aria-hidden="true" className="size-4" />
          )}
          <span className={cn('truncate', collapsed && 'sr-only')}>{label}</span>
        </Button>
      </div>
    </aside>
  );
}
