import { lazy, Suspense } from 'react';
import type { RouteObject } from 'react-router-dom';

import { WarehouseScopeProvider } from '@/features/administration/warehouses/WarehouseScopeProvider';
import {
  MOVEMENT_FORM_TYPES,
  MOVEMENT_FORMS,
  MOVEMENTS_PATH,
} from '@/features/inventory/types/movement-form-routes';
import { LOGIN_PATH } from '@/shared/auth/next-path';
import { PageFallback } from '@/shared/components/page-fallback';
import { AppShell } from '@/shared/layout/app-shell';
import { navigationSections } from '@/shared/navigation/navigation';

import { NotFoundPage } from './not-found-page';
import { RouteErrorPage } from './route-error-page';
import { DefaultPage, RequirePermission, RequireSession } from './SessionRoutes';

const LoginPage = lazy(() => import('@/features/auth/components/LoginPage'));
const AccountPage = lazy(() => import('@/features/auth/components/AccountPage'));
const MovementFormPage = lazy(() => import('@/features/inventory/pages/MovementFormPage'));
const pagesByPath = {
  '/inventory/stock': lazy(() => import('@/features/inventory/pages/StockPage')),
  '/inventory/movements': lazy(() => import('@/features/inventory/pages/MovementsPage')),
  '/inventory/kardex': lazy(() => import('@/features/inventory/pages/KardexPage')),
  '/catalog/products': lazy(() => import('@/features/catalog/pages/ProductsPage')),
  '/catalog/categories': lazy(() => import('@/features/catalog/pages/CategoriesPage')),
  '/catalog/units': lazy(() => import('@/features/catalog/pages/UnitsPage')),
  '/administration/users': lazy(() => import('@/features/administration/pages/UsersPage')),
  '/administration/warehouses': lazy(
    () => import('@/features/administration/pages/WarehousesPage'),
  ),
  '/administration/audit': lazy(() => import('@/features/administration/pages/AuditLogsPage')),
};

export const appRoutes: RouteObject[] = [
  {
    path: LOGIN_PATH,
    element: (
      <Suspense
        fallback={
          <main className="px-4 py-6">
            <PageFallback />
          </main>
        }
      >
        <LoginPage />
      </Suspense>
    ),
    errorElement: <RouteErrorPage standalone />,
  },
  {
    path: '/',
    element: <RequireSession />,
    errorElement: <RouteErrorPage standalone />,
    children: [
      {
        element: (
          <WarehouseScopeProvider>
            <AppShell />
          </WarehouseScopeProvider>
        ),
        children: [
          { index: true, element: <DefaultPage /> },
          {
            errorElement: <RouteErrorPage />,
            children: [
              { path: 'account', element: <AccountPage /> },
              ...MOVEMENT_FORM_TYPES.map((kind) => ({
                path: MOVEMENTS_PATH + '/' + MOVEMENT_FORMS[kind].slug,
                element: (
                  <RequirePermission
                    item={{
                      requiredPermission: MOVEMENT_FORMS[kind].permission,
                      labelKey: `inventory.write.titles.${kind}`,
                    }}
                  >
                    <MovementFormPage key={kind} kind={kind} />
                  </RequirePermission>
                ),
              })),
              ...navigationSections.flatMap((section) =>
                section.items.map((item) => {
                  if (!Object.hasOwn(pagesByPath, item.path))
                    throw new Error(`Missing navigation page for ${item.path}`);
                  const Page = pagesByPath[item.path as keyof typeof pagesByPath];
                  return {
                    path: item.path,
                    element: (
                      <RequirePermission item={item}>
                        <Page />
                      </RequirePermission>
                    ),
                  };
                }),
              ),
            ],
          },
        ],
      },
    ],
  },
  { path: '*', element: <NotFoundPage /> },
];
