import { useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ChevronRight } from 'lucide-react';

import { findNavigationMatch } from '@/shared/navigation/navigation';

export function Breadcrumbs() {
  const { t } = useTranslation();
  const { pathname } = useLocation();
  const match = findNavigationMatch(pathname);

  if (!match) return null;

  return (
    <nav aria-label={t('nav.breadcrumb')} className="min-w-0">
      <ol className="flex min-w-0 items-center gap-1.5 text-sm">
        <li className="hidden truncate text-text-muted sm:block">{t(match.section.labelKey)}</li>
        <li aria-hidden="true" className="hidden sm:block">
          <ChevronRight className="size-3.5 text-text-muted" />
        </li>
        <li aria-current="page" className="truncate font-medium text-text">
          {t(match.item.labelKey)}
        </li>
      </ol>
    </nav>
  );
}
