import { lazy } from 'react';
import { createBrowserRouter, Navigate } from 'react-router-dom';

import { AppShell } from '@/shared/layout/app-shell';

import { NotFoundPage } from './not-found-page';
import { RouteErrorPage } from './route-error-page';

const StockPage = lazy(() => import('@/features/inventory/pages/StockPage'));
const MovementsPage = lazy(() => import('@/features/inventory/pages/MovementsPage'));
const KardexPage = lazy(() => import('@/features/inventory/pages/KardexPage'));
const ProductsPage = lazy(() => import('@/features/catalog/pages/ProductsPage'));
const CategoriesPage = lazy(() => import('@/features/catalog/pages/CategoriesPage'));
const UnitsPage = lazy(() => import('@/features/catalog/pages/UnitsPage'));
const UsersPage = lazy(() => import('@/features/administration/pages/UsersPage'));
const WarehousesPage = lazy(() => import('@/features/administration/pages/WarehousesPage'));
const AuditLogsPage = lazy(() => import('@/features/administration/pages/AuditLogsPage'));

export const router = createBrowserRouter([
  {
    path: '/',
    element: <AppShell />,
    errorElement: <RouteErrorPage standalone />,
    children: [
      { index: true, element: <Navigate to="/inventory/stock" replace /> },
      {
        // Pathless boundary: page failures keep the shell and its navigation usable.
        errorElement: <RouteErrorPage />,
        children: [
          { path: 'inventory/stock', element: <StockPage /> },
          { path: 'inventory/movements', element: <MovementsPage /> },
          { path: 'inventory/kardex', element: <KardexPage /> },
          { path: 'catalog/products', element: <ProductsPage /> },
          { path: 'catalog/categories', element: <CategoriesPage /> },
          { path: 'catalog/units', element: <UnitsPage /> },
          { path: 'administration/users', element: <UsersPage /> },
          { path: 'administration/warehouses', element: <WarehousesPage /> },
          { path: 'administration/audit', element: <AuditLogsPage /> },
        ],
      },
    ],
  },
  { path: '*', element: <NotFoundPage /> },
]);
