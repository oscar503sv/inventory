import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { act } from 'react';
import { createMemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { App } from '@/app/App';
import { appRoutes } from '@/app/router';
import { accessTokenStore } from '@/shared/api/client';
import { createQueryClient } from '@/shared/query/query-client';
import { WAREHOUSE_IDS, warehouseFixture } from '@/test/warehouses';
import '@/features/inventory/pages/StockPage';
import '@/features/inventory/pages/MovementsPage';
import '@/features/inventory/pages/KardexPage';

const PRODUCT = 'a93e8e93-5001-44b6-80f0-31a8990f2724';
const WAREHOUSE = WAREHOUSE_IDS.central;
const MOVEMENT = '4f1e5d64-3ea5-4e1f-9d3f-9b2f7b1c0a11';
const USER = '971bd938-7970-40d6-8c8d-e1be4734f238';
const DATE = '2025-01-03T15:00:00Z';
const PRODUCT_RECORD = {
  id: PRODUCT,
  sku: 'QA-PRODUCT',
  name: 'Rodamiento',
  code: 'R1',
  minimumStock: 2000,
};
const STOCK = {
  warehouseId: WAREHOUSE,
  productId: PRODUCT,
  quantity: 1234.5678,
  reservedQuantity: 2,
  availableQuantity: 1232.5678,
};
const MOVEMENT_RECORD = {
  id: MOVEMENT,
  movementNumber: 'MOV-001',
  movementType: 'Entry',
  warehouseId: WAREHOUSE,
  destinationWarehouseId: null,
  status: 'Completed',
  createdBy: USER,
  createdAtUtc: DATE,
  notes: '',
  lineCount: 1,
};
function page(items: unknown[], url: URL, total = items.length) {
  const pageSize = Number(url.searchParams.get('pageSize') ?? 20);
  return Response.json({
    items,
    page: Number(url.searchParams.get('page') ?? 1),
    pageSize,
    totalCount: total,
    totalPages: Math.ceil(total / pageSize),
  });
}

function open(path: string, override?: (url: URL) => Promise<Response> | Response | undefined) {
  const request = vi.fn<typeof fetch>(async (input) => {
    const url = new URL(String(input), location.origin);
    const overridden = await override?.(url);
    if (overridden) return overridden;
    switch (url.pathname) {
      case '/api/v1/auth/refresh':
        return Response.json({ accessToken: 'testing', userId: USER });
      case '/api/v1/users/me':
        return Response.json({
          id: USER,
          email: 'user@example.test',
          fullName: 'Test User',
          userName: 'tester',
          warehouseIds: [WAREHOUSE],
          permissions: ['inventory.read', 'products.read'],
          hasAllWarehousesAccess: false,
        });
      case '/api/v1/warehouses':
        return Response.json([warehouseFixture({ id: WAREHOUSE, name: 'Bodega Central' })]);
      case '/api/v1/products':
        return page([PRODUCT_RECORD], url);
      case '/api/v1/products/' + PRODUCT:
        return Response.json(PRODUCT_RECORD);
      case '/api/v2/inventory/stock':
        return page([STOCK], url, 125);
      case '/api/v1/inventory/movements':
        return page([MOVEMENT_RECORD], url, 110);
      case '/api/v1/inventory/movements/' + MOVEMENT:
        return Response.json({
          ...MOVEMENT_RECORD,
          lines: [{ productId: PRODUCT, quantity: 5, unitCost: 1 }],
        });
      case '/api/v2/inventory/kardex':
        return page(
          [
            {
              timestampUtc: DATE,
              movementNumber: 'MOV-001',
              movementType: 'Adjustment',
              warehouseId: WAREHOUSE,
              quantity: -2,
              runningBalance: 20.1234,
            },
          ],
          url,
        );
      default:
        return new Response(null, { status: 404 });
    }
  });
  vi.stubGlobal('fetch', request);
  const router = createMemoryRouter(appRoutes, { initialEntries: [path] });
  const user = userEvent.setup({ delay: null });
  render(<App appRouter={router} client={createQueryClient()} />);
  return { user, request, router };
}

afterEach(() => {
  vi.unstubAllGlobals();
  accessTokenStore.clear();
});

describe('Inventory queries', () => {
  it('shows skeleton, empty state, localized failure and retry', async () => {
    let complete: (value: Response) => void = () => undefined;
    let calls = 0;
    const { user } = open('/inventory/stock?warehouseId=all', (url) => {
      if (!url.pathname.endsWith('/stock')) return;
      if (++calls === 1)
        return new Promise((resolve) => {
          complete = resolve;
        });
      return page([], url);
    });
    expect(await screen.findByRole('table', { name: 'Existencias' })).toHaveAttribute(
      'aria-busy',
      'true',
    );
    await act(async () =>
      complete(Response.json({ detail: 'Private server detail' }, { status: 503 })),
    );
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'El servidor no pudo completar la operación.',
    );
    expect(screen.queryByText('Private server detail')).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Reintentar' }));
    expect(await screen.findByText('Ninguna existencia coincide con estos filtros.')).toBeVisible();
  });

  it('restores filters and pagination from URL and browser history using the keyboard', async () => {
    const { user, router, request } = open('/inventory/stock?warehouseId=all&page=2&pageSize=10');
    const next = await screen.findByRole('button', { name: 'Página siguiente' });
    await waitFor(() => expect(next).toBeEnabled());
    next.focus();
    await user.keyboard('{Enter}');
    expect(router.state.location.search).toContain('page=3');
    const picker = screen.getByRole('button', { name: /Bodega Todas las bodegas/ });
    picker.focus();
    await user.keyboard('{Enter}');
    const searchInput = await screen.findByRole('combobox', { name: 'Bodega', expanded: true });
    expect(searchInput).toHaveFocus();
    await user.keyboard('{ArrowDown}{Enter}');
    await waitFor(() => expect(router.state.location.search).toContain('warehouseId=' + WAREHOUSE));
    expect(router.state.location.search).not.toContain('page=3');
    await act(async () => router.navigate(-1));
    expect(router.state.location.search).toContain('page=3');
    expect(request.mock.calls.some(([url]) => String(url).includes('page=3'))).toBe(true);
  });

  it('searches the product catalog then applies the selected product ID to stock', async () => {
    const { user, request, router } = open('/inventory/stock?warehouseId=all');
    await user.click(await screen.findByRole('button', { name: 'Producto Todos los productos' }));
    const input = await screen.findByRole('combobox', { name: 'Producto', expanded: true });
    await user.type(input, 'Roda');
    await waitFor(() =>
      expect(request.mock.calls.some(([url]) => String(url).includes('search=Roda'))).toBe(true),
    );
    await screen.findByRole('option', { name: 'Rodamiento · QA-PRODUCT' });
    await user.keyboard('{ArrowDown}{Enter}');
    expect(router.state.location.search).toContain('productId=' + PRODUCT);
    expect(screen.getByRole('button', { name: 'Producto Rodamiento' })).toHaveFocus();
  });

  it('omits the default scoped warehouse from the applied filter count', async () => {
    localStorage.setItem('inventory.warehouseId', WAREHOUSE);
    const { router, user } = open('/inventory/stock');
    expect(await screen.findByRole('button', { name: 'Bodega Bodega Central' })).toBeVisible();
    expect(screen.getByText('0 filtros aplicados')).toBeVisible();
    expect(new URLSearchParams(router.state.location.search).get('warehouseId')).toBe(WAREHOUSE);

    await user.click(screen.getByRole('button', { name: 'Producto Todos los productos' }));
    await user.click(await screen.findByRole('option', { name: 'Rodamiento · QA-PRODUCT' }));
    expect(screen.getByText('1 filtro aplicado')).toBeVisible();
  });

  it('drops an orphan stored warehouse id before querying stock', async () => {
    const removed = '11111111-1111-4111-8111-111111111111';
    localStorage.setItem('inventory.warehouseId', removed);
    const { router, request } = open('/inventory/stock');

    await waitFor(() => expect(localStorage.getItem('inventory.warehouseId')).toBeNull());
    expect(
      await screen.findByRole('button', { name: 'Bodega Todas las bodegas autorizadas' }),
    ).toBeVisible();
    await waitFor(() =>
      expect(new URLSearchParams(router.state.location.search).get('warehouseId')).toBe('all'),
    );

    const stockRequests = request.mock.calls
      .map(([url]) => new URL(String(url), location.origin))
      .filter(({ pathname }) => pathname === '/api/v2/inventory/stock');
    expect(stockRequests.length).toBeGreaterThan(0);
    expect(
      stockRequests.every((url) => {
        const warehouseId = url.searchParams.get('warehouseId');
        return warehouseId === null || warehouseId === 'all';
      }),
    ).toBe(true);
  });

  it('shows the minimum indicator and formats stock and dates in Spanish and English', async () => {
    const { user, router } = open('/inventory/stock?warehouseId=all');
    const low = await screen.findByText('Bajo el mínimo');
    const row = low.closest('tr');
    expect(row).not.toBeNull();
    expect(
      within(row!).getByText(
        new Intl.NumberFormat('es', { maximumFractionDigits: 4 }).format(1234.5678),
      ),
    ).toBeVisible();
    await user.selectOptions(screen.getByRole('combobox', { name: 'Idioma' }), 'en');
    expect(
      screen.getByText(new Intl.NumberFormat('en', { maximumFractionDigits: 4 }).format(1234.5678)),
    ).toBeVisible();
    await act(async () => router.navigate('/inventory/movements'));
    const date = new Date(DATE);
    const dateOptions = { dateStyle: 'medium', timeStyle: 'short' } as const;
    expect(
      await screen.findByText(new Intl.DateTimeFormat('en', dateOptions).format(date)),
    ).toHaveAttribute('datetime', DATE);
    await user.selectOptions(screen.getByRole('combobox', { name: 'Language' }), 'es');
    expect(screen.getByText(new Intl.DateTimeFormat('es', dateOptions).format(date))).toBeVisible();
  });

  it('opens a shareable detail from a row and restores keyboard focus on close', async () => {
    const { user, router } = open('/inventory/movements?pageSize=10&type=Entry#main-content');
    const link = await screen.findByRole('link', { name: 'MOV-001' });
    link.focus();
    await user.keyboard('{Enter}');
    expect(link.getAttribute('href')).toContain('movement=' + MOVEMENT);
    expect(router.state.location.search).toContain('movement=' + MOVEMENT);
    const dialog = await screen.findByRole('dialog', { name: 'Detalle del movimiento' });
    expect(await within(dialog).findByText('Rodamiento')).toBeVisible();
    expect(router.state.location.hash).toBe('#main-content');
    await user.keyboard('{Escape}');
    await waitFor(() => expect(link).toHaveFocus());
    expect(router.state.location.search).toBe('?pageSize=10&type=Entry');
  });

  it('formats the movement unit cost as USD in Spanish and English', async () => {
    const unitCost = 1234.5678;
    const { user } = open('/inventory/movements', (url) => {
      if (url.pathname.endsWith('/' + MOVEMENT)) {
        return Response.json({
          ...MOVEMENT_RECORD,
          lines: [{ productId: PRODUCT, quantity: 5, unitCost }],
        });
      }
    });

    const options: Intl.NumberFormatOptions = {
      style: 'currency',
      currency: 'USD',
      minimumFractionDigits: 2,
      maximumFractionDigits: 4,
    };
    await user.click(await screen.findByRole('link', { name: 'MOV-001' }));
    expect(
      await screen.findByRole('cell', {
        name: (name) =>
          name.replace(/\s+/g, ' ') ===
          new Intl.NumberFormat('es', options).format(unitCost).replace(/\s+/g, ' '),
      }),
    ).toBeVisible();
    await user.keyboard('{Escape}');
    await user.selectOptions(screen.getByRole('combobox', { name: 'Idioma' }), 'en');
    await user.click(await screen.findByRole('link', { name: 'MOV-001' }));
    expect(
      await screen.findByRole('cell', {
        name: new Intl.NumberFormat('en', options).format(unitCost),
      }),
    ).toBeVisible();
  });

  it.each([
    [403, 'No tienes permisos para realizar esta acción.'],
    [404, 'El movimiento no existe o está fuera de tu acceso a bodegas.'],
  ])('localizes detail error %s and closes the deep link with Escape', async (status, message) => {
    const { user, router } = open('/inventory/movements?movement=' + MOVEMENT, (url) => {
      if (url.pathname.endsWith('/' + MOVEMENT)) return new Response(null, { status });
    });
    const dialog = await screen.findByRole('dialog', { name: 'Detalle del movimiento' });
    expect(await within(dialog).findByRole('alert')).toHaveTextContent(message);
    await user.keyboard('{Escape}');
    await waitFor(() => expect(router.state.location.search).not.toContain('movement='));
  });

  it('requires both selections and preserves the running and opening balances', async () => {
    const { router, request } = open('/inventory/kardex?productId=' + PRODUCT);
    expect(
      await screen.findByText('Selecciona un producto y una bodega para consultar su historial.'),
    ).toBeVisible();
    expect(
      request.mock.calls.some(([url]) => String(url).includes('/api/v2/inventory/kardex')),
    ).toBe(false);
    await act(async () =>
      router.navigate('/inventory/kardex?productId=' + PRODUCT + '&warehouseId=' + WAREHOUSE),
    );
    expect(await screen.findByText('Saldo de apertura de esta página: 22,1234')).toBeVisible();
    expect(screen.getByText('20,1234')).toBeVisible();
  });

  it('uses the preceding running balance as the opening balance on later pages', async () => {
    const pageSize = 10;
    const startingBalance = 100;
    const quantity = 1.25;
    const entries = Array.from({ length: 24 }, (_, index) => ({
      timestampUtc: DATE,
      movementNumber: `MOV-${index + 1}`,
      movementType: 'Entry',
      warehouseId: WAREHOUSE,
      quantity,
      runningBalance: startingBalance + (index + 1) * quantity,
    }));
    const { user, router } = open(
      `/inventory/kardex?productId=${PRODUCT}&warehouseId=${WAREHOUSE}&pageSize=${pageSize}`,
      (url) => {
        if (url.pathname !== '/api/v2/inventory/kardex') return;
        const offset = (Number(url.searchParams.get('page')) - 1) * pageSize;
        return page(entries.slice(offset, offset + pageSize), url, entries.length);
      },
    );
    expect(await screen.findByText('Saldo de apertura de esta página: 100')).toBeVisible();

    await user.click(screen.getByRole('button', { name: 'Página siguiente' }));
    expect(await screen.findByText('Saldo de apertura de esta página: 112,5')).toBeVisible();
    expect(screen.getByRole('cell', { name: '113,75' })).toBeVisible();
    expect(new URLSearchParams(router.state.location.search).get('page')).toBe('2');

    await user.click(screen.getByRole('button', { name: 'Página siguiente' }));
    expect(await screen.findByText('Saldo de apertura de esta página: 125')).toBeVisible();
    expect(screen.getByRole('cell', { name: '126,25' })).toBeVisible();
    expect(new URLSearchParams(router.state.location.search).get('page')).toBe('3');
  });

  it('rejects inverted and oversized URL ranges before querying', async () => {
    const { router, request } = open('/inventory/movements?from=2025-12-01&to=2025-01-01');
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'La fecha inicial debe ser anterior o igual',
    );
    await act(async () => router.navigate('/inventory/movements?from=2024-01-01&to=2025-01-01'));
    expect(screen.getByRole('alert')).toHaveTextContent('Selecciona un rango de hasta 366 días.');
    expect(
      request.mock.calls.some(([url]) => String(url).includes('/api/v1/inventory/movements')),
    ).toBe(false);
  });

  it('bounds pagination and localizes a forbidden stock query', async () => {
    const { request } = open(
      '/inventory/stock?warehouseId=' + WAREHOUSE + '&page=5000&pageSize=201',
      (url) => {
        if (url.pathname.endsWith('/stock')) return new Response(null, { status: 403 });
      },
    );
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'No tienes permisos para realizar esta acción.',
    );
    const stock = request.mock.calls.find(([url]) =>
      String(url).startsWith('/api/v2/inventory/stock?'),
    );
    expect(String(stock?.[0])).toContain('page=1000&pageSize=20');
    expect(screen.getByRole('button', { name: 'Página siguiente' })).toHaveAttribute(
      'aria-disabled',
      'true',
    );
  });
});
