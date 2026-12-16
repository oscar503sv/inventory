import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';

import { LOGIN_PATH, safeNextPath } from '@/shared/auth/next-path';
import type { PermissionCode } from '@/shared/auth/permissions';
import { usePermissions } from '@/shared/auth/permissions-provider';
import { useSession } from '@/shared/auth/session-context';
import { PageFallback } from '@/shared/components/page-fallback';
import { usePageTitle } from '@/shared/components/use-page-title';
import {
  filterNavigationByPermissions,
  hasPagePermission,
  navigationSections,
} from '@/shared/navigation/navigation';

import type { NavigationItemLabelKey } from '@/shared/navigation/navigation';
import type { MovementType } from '@/features/inventory/api/inventory';

import { ForbiddenPage } from './ForbiddenPage';

export function RequireSession() {
  const { session } = useSession();
  const { pathname, search, hash, key } = useLocation();

  if (session.status === 'loading') {
    return (
      <main className="px-4 py-6">
        <PageFallback />
      </main>
    );
  }

  if (session.status === 'unauthenticated') {
    if (session.reason === 'logout' && session.fromLocationKey === key) {
      return <Navigate to={LOGIN_PATH} replace />;
    }
    const next = safeNextPath(pathname + search + hash);
    return (
      <Navigate
        to={
          next
            ? { pathname: LOGIN_PATH, search: new URLSearchParams({ next }).toString() }
            : LOGIN_PATH
        }
        replace
      />
    );
  }

  return <Outlet />;
}

export function DefaultPage() {
  const permissions = usePermissions();
  const firstSection = filterNavigationByPermissions(navigationSections, permissions)[0];
  const firstPage = firstSection?.items[0];
  return firstPage ? <Navigate to={firstPage.path} replace /> : <ForbiddenPage />;
}

interface PagePermission {
  requiredPermission: PermissionCode;
  labelKey: NavigationItemLabelKey | `inventory.write.titles.${MovementType}`;
}

export function RequirePermission({
  item,
  children,
}: {
  item: PagePermission;
  children: React.ReactNode;
}) {
  const permissions = usePermissions();
  return hasPagePermission(permissions, item.requiredPermission) ? (
    <TitledPage item={item}>{children}</TitledPage>
  ) : (
    <ForbiddenPage />
  );
}

function TitledPage({ item, children }: { item: PagePermission; children: React.ReactNode }) {
  const { t } = useTranslation();
  usePageTitle(t(item.labelKey));
  return children;
}
