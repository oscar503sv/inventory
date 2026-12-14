import { NavLink } from 'react-router-dom';
import { useTranslation } from 'react-i18next';

import { cn } from '@/lib/utils';
import { usePermissions } from '@/shared/auth/permissions-provider';
import { filterNavigationByPermissions, navigationSections } from '@/shared/navigation/navigation';

interface SidebarNavProps {
  collapsed: boolean;
  onNavigate?: () => void;
}

export function SidebarNav({ collapsed, onNavigate }: SidebarNavProps) {
  const { t } = useTranslation();
  const permissions = usePermissions();
  const sections = filterNavigationByPermissions(navigationSections, permissions);

  return (
    <nav aria-label={t('nav.primary')} className="flex-1 overflow-y-auto px-2 py-3">
      {sections.length === 0 ? (
        <p className="px-2 py-1 text-xs leading-relaxed text-text-muted">{t('nav.empty')}</p>
      ) : null}

      {sections.map((section) => {
        const headingId = `sidebar-section-${section.id}`;

        return (
          <div key={section.id} className="mb-4 last:mb-0">
            <h2
              id={headingId}
              className={cn(
                'px-2 pb-1 text-xs font-medium tracking-wide text-text-muted uppercase',
                collapsed && 'sr-only',
              )}
            >
              {t(section.labelKey)}
            </h2>
            <ul aria-labelledby={headingId} className="space-y-0.5">
              {section.items.map((item) => {
                const Icon = item.icon;

                return (
                  <li key={item.id}>
                    <NavLink
                      to={item.path}
                      onClick={onNavigate}
                      className={({ isActive }) =>
                        cn(
                          'relative flex items-center gap-2 rounded-md px-2 py-1.5 text-sm text-text-muted transition-colors duration-(--duration-fast) ease-(--ease-standard) hover:bg-surface-muted hover:text-text',
                          isActive && 'bg-surface-muted font-medium text-text',
                          collapsed && 'justify-center px-0',
                        )
                      }
                    >
                      {({ isActive }) => (
                        <>
                          {isActive ? (
                            <span
                              aria-hidden="true"
                              className="absolute inset-y-1 left-0 w-0.5 rounded-full bg-accent"
                            />
                          ) : null}
                          <Icon aria-hidden="true" className="size-4 shrink-0" />
                          <span className={cn('truncate', collapsed && 'sr-only')}>
                            {t(item.labelKey)}
                          </span>
                        </>
                      )}
                    </NavLink>
                  </li>
                );
              })}
            </ul>
          </div>
        );
      })}
    </nav>
  );
}
