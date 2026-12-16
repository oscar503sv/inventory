import { StrictMode } from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';

import { accessTokenStore, apiRequest } from '@/shared/api/client';
import { permissionCodes } from '@/shared/auth/permissions';
import { createQueryClient } from '@/shared/query/query-client';
import { warehouseFixture } from '@/test/warehouses';

import { App } from './App';
import { appRoutes } from './router';
import '@/features/auth/components/LoginPage';
import '@/features/auth/components/AccountPage';
import '@/features/inventory/pages/StockPage';
import '@/features/inventory/pages/KardexPage';
import '@/features/catalog/pages/ProductsPage';

const ACCOUNT = {
  id: '4f1e5d64-3ea5-4e1f-9d3f-9b2f7b1c0a11',
  email: 'user@example.com',
  userName: 'test-user',
  fullName: 'Test User',
  permissions: [permissionCodes.inventoryRead],
  hasAllWarehousesAccess: false,
  warehouseIds: ['a93e8e93-5001-44b6-80f0-31a8990f2724'],
};
const WAREHOUSES = [
  warehouseFixture({ id: ACCOUNT.warehouseIds[0]!, name: 'Central', address: 'Main street' }),
  warehouseFixture({
    id: 'ca731534-e4a7-48eb-b766-4df1bb021699',
    code: 'OUT',
    name: 'Outside scope',
    address: 'Other street',
  }),
];
const ACCESS_TOKEN = 'test-memory-access-token';
const PROBLEM_TEXT = 'Internal backend detail';

interface MockSession {
  refresh?: () => Response;
  login?: () => Response;
  logout?: () => Response;
  permissions?: string[];
}

function mockSession(overrides: MockSession = {}) {
  const fetchMock = vi.fn<typeof fetch>(async (url, options) => {
    const headers = new Headers(options?.headers);
    const path = new URL(String(url), location.origin).pathname;

    switch (path) {
      case '/api/v1/auth/refresh':
        expect(headers.get('X-Requested-With')).toBe('XMLHttpRequest');
        expect(headers.has('Authorization')).toBe(false);
        expect(options?.credentials).toBe('include');
        return (
          overrides.refresh?.() ?? Response.json({ accessToken: ACCESS_TOKEN, userId: ACCOUNT.id })
        );
      case '/api/v1/auth/login':
        expect(headers.has('Authorization')).toBe(false);
        expect(options?.credentials).toBe('include');
        expect(JSON.parse(String(options?.body))).toEqual({
          email: ACCOUNT.email,
          password: 'Password#123',
        });
        return (
          overrides.login?.() ??
          Response.json({ accessToken: ACCESS_TOKEN, userId: ACCOUNT.id, refreshToken: null })
        );
      case '/api/v1/users/me':
        expect(headers.get('Authorization')).toBe(`Bearer ${ACCESS_TOKEN}`);
        return Response.json({
          ...ACCOUNT,
          permissions: overrides.permissions ?? ACCOUNT.permissions,
        });
      case '/api/v1/warehouses':
        return Response.json(WAREHOUSES);
      case '/api/v2/inventory/stock':
        return Response.json({ items: [], page: 1, pageSize: 20, totalCount: 0, totalPages: 0 });
      case '/api/v1/auth/logout':
        expect(headers.get('X-Requested-With')).toBe('XMLHttpRequest');
        expect(headers.get('Authorization')).toBe(`Bearer ${ACCESS_TOKEN}`);
        expect(options?.credentials).toBe('include');
        return overrides.logout?.() ?? new Response(null, { status: 204 });
      default:
        return new Response(null, { status: 401 });
    }
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

function renderApp(path: string) {
  const router = createMemoryRouter(appRoutes, { initialEntries: [path] });
  const client = createQueryClient();
  const user = userEvent.setup({ delay: null });
  render(
    <StrictMode>
      <App appRouter={router} client={client} />
    </StrictMode>,
  );
  return { router, client, user };
}

async function fillAndSubmit(user: ReturnType<typeof userEvent.setup>) {
  await user.type(
    await screen.findByRole('textbox', { name: 'Correo electrónico' }),
    ACCOUNT.email,
  );
  await user.type(screen.getByLabelText('Contraseña', { selector: 'input' }), 'Password#123');
  await user.click(screen.getByRole('button', { name: 'Iniciar sesión' }));
}

function noCookie() {
  return new Response(null, { status: 400 });
}

afterEach(() => {
  vi.unstubAllGlobals();
  accessTokenStore.clear();
  window.sessionStorage.clear();
});

describe('App session', () => {
  it('silently restores the session once, renders the permitted shell and redirects away from login', async () => {
    const fetchMock = mockSession();
    const { router } = renderApp('/login');

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Existencias' }),
    ).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/inventory/stock');
    expect(screen.getByRole('navigation', { name: 'Navegación principal' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Saltar al contenido' })).toHaveAttribute(
      'href',
      '#main-content',
    );
    expect(screen.getByRole('link', { name: 'Existencias' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Usuarios' })).not.toBeInTheDocument();
    expect(
      fetchMock.mock.calls.filter(([url]) => String(url).endsWith('/auth/refresh')),
    ).toHaveLength(1);
  });

  it('returns focus to the menu button when the mobile drawer closes', async () => {
    mockSession();
    const { user } = renderApp('/');
    const opener = await screen.findByRole('button', { name: 'Abrir menú de navegación' });

    await user.click(opener);
    expect(await screen.findByRole('dialog')).toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: 'Bodega' })).toBeEnabled();
    await user.keyboard('{Escape}');
    await waitFor(() => expect(opener).toHaveFocus());
  });

  it('keeps the intended route when restoration fails, then signs in without storing the token', async () => {
    mockSession({ refresh: noCookie });
    const { router, user } = renderApp('/inventory/kardex?sort=date#main-content');
    const storageWrites = vi.spyOn(Storage.prototype, 'setItem');

    expect(await screen.findByRole('heading', { name: 'Iniciar sesión' })).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/login');
    expect(new URLSearchParams(router.state.location.search).get('next')).toBe(
      '/inventory/kardex?sort=date#main-content',
    );

    await fillAndSubmit(user);

    expect(await screen.findByRole('heading', { level: 1, name: 'Kardex' })).toBeInTheDocument();
    expect(router.state.location).toMatchObject({
      pathname: '/inventory/kardex',
      search: '?sort=date',
      hash: '#main-content',
    });
    expect(storageWrites.mock.calls.flat().join(' ')).not.toContain(ACCESS_TOKEN);
    expect(Object.values(window.localStorage)).not.toContain(ACCESS_TOKEN);
    expect(Object.values(window.sessionStorage)).not.toContain(ACCESS_TOKEN);
    expect(document.title).toBe('Kardex · Zorqen');
  });

  it('rejects an external next destination and opens the first permitted section', async () => {
    mockSession({ permissions: [permissionCodes.productsRead] });
    const { router } = renderApp('/login?next=%2F%2Foutside.example%2F');
    expect(await screen.findByRole('heading', { level: 1, name: 'Productos' })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/catalog/products');
  });

  it('shows a localized 403 for an authenticated user without the route permission', async () => {
    mockSession();
    renderApp('/administration/users');

    expect(
      await screen.findByRole('heading', { name: '403 · Acceso denegado' }),
    ).toBeInTheDocument();
    expect(screen.getByText('No tienes permisos para realizar esta acción.')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Usuarios' })).not.toBeInTheDocument();
  });

  it.each([
    ['invalid credentials', 401, {}, undefined, 'Correo electrónico o contraseña incorrectos.'],
    [
      'validation errors',
      400,
      { errors: { Email: [PROBLEM_TEXT] } },
      undefined,
      'Ingresa un correo electrónico válido.',
    ],
    ['rate limit', 429, {}, '20', 'Demasiados intentos. Inténtalo en 20 segundos.'],
    [
      'server error',
      503,
      {},
      undefined,
      'El servidor no pudo completar la operación. Inténtalo más tarde.',
    ],
  ] as const)(
    'localizes login failure for %s',
    async (_name, status, body, retryAfter, message) => {
      const fetchMock = mockSession({
        refresh: noCookie,
        login: () =>
          Response.json(
            { detail: PROBLEM_TEXT, ...body },
            {
              status,
              headers: retryAfter ? { 'Retry-After': retryAfter } : {},
            },
          ),
      });
      const { user } = renderApp('/login');

      await fillAndSubmit(user);

      const alert = await screen.findByRole('alert');
      expect(alert).toHaveTextContent(message);
      expect(alert).toHaveFocus();
      expect(screen.queryByText(PROBLEM_TEXT)).not.toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Iniciar sesión' })).toBeEnabled();
      expect(
        fetchMock.mock.calls.filter(([url]) => String(url).endsWith('/auth/refresh')),
      ).toHaveLength(1);
      if (status === 400) {
        expect(
          screen.getByRole('textbox', { name: 'Correo electrónico' }),
        ).toHaveAccessibleDescription(message);
      }
    },
  );

  it('validates required fields, supports password visibility and switches languages on login', async () => {
    mockSession({ refresh: noCookie });
    const { user } = renderApp('/login');
    await user.click(await screen.findByRole('button', { name: 'Iniciar sesión' }));
    expect(await screen.findAllByRole('alert')).toHaveLength(2);
    expect(screen.getByLabelText('Contraseña', { selector: 'input' })).toHaveAccessibleDescription(
      'Ingresa tu contraseña.',
    );

    await user.click(screen.getByRole('button', { name: 'Mostrar contraseña' }));
    expect(screen.getByRole('textbox', { name: 'Contraseña' })).toHaveAttribute('type', 'text');
    await user.selectOptions(screen.getByRole('combobox', { name: 'Idioma' }), 'en');

    expect(await screen.findByRole('heading', { name: 'Sign in' })).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'Email' })).toHaveAccessibleDescription(
      'Enter a valid email address.',
    );
    expect(document.documentElement.lang).toBe('en');
    expect(document.title).toBe('Sign in · Zorqen');
  });

  it('redirects to login with the current destination when a refresh fails', async () => {
    const refresh = vi
      .fn()
      .mockImplementationOnce(() =>
        Response.json({ accessToken: ACCESS_TOKEN, userId: ACCOUNT.id }),
      )
      .mockImplementationOnce(() => new Response(null, { status: 401 }));
    mockSession({ refresh });
    const { router } = renderApp('/inventory/stock?bin=A#main-content');
    await screen.findByRole('heading', { level: 1, name: 'Existencias' });

    await expect(apiRequest('/api/v1/stock', z.unknown())).rejects.toMatchObject({ status: 401 });

    expect(await screen.findByRole('heading', { name: 'Iniciar sesión' })).toBeInTheDocument();
    const next = new URL(
      new URLSearchParams(router.state.location.search).get('next') ?? '',
      location.origin,
    );
    expect(next.pathname).toBe('/inventory/stock');
    expect(next.searchParams.get('bin')).toBe('A');
    expect(next.hash).toBe('#main-content');
    expect(accessTokenStore.get()).toBeNull();
    expect(refresh).toHaveBeenCalledTimes(2);
    expect(screen.getByRole('alert')).toHaveTextContent('Tu sesión expiró.');
  });

  it('shows the current account and signs out locally even when logout fails', async () => {
    const logout = vi.fn(() => new Response(null, { status: 503 }));
    mockSession({ logout });
    const { router, client, user } = renderApp('/inventory/stock');
    await screen.findByRole('heading', { level: 1, name: 'Existencias' });

    const menu = screen.getByRole('button', { name: 'Menú de cuenta' });
    menu.focus();
    await user.keyboard('{Enter}');
    expect(await screen.findByText(ACCOUNT.fullName)).toBeInTheDocument();
    expect(screen.getByText(ACCOUNT.email)).toBeInTheDocument();
    await user.click(screen.getByRole('menuitem', { name: 'Perfil' }));
    expect(await screen.findByRole('heading', { name: 'Perfil' })).toBeInTheDocument();

    client.setQueryData(['private'], { secret: true });
    menu.focus();
    await user.keyboard('{Enter}');
    await user.click(await screen.findByRole('menuitem', { name: 'Cerrar sesión' }));

    expect(await screen.findByRole('heading', { name: 'Iniciar sesión' })).toBeInTheDocument();
    expect(router.state.location).toMatchObject({ pathname: '/login', search: '' });
    expect(screen.getByRole('alert')).toHaveTextContent(
      'No se pudo confirmar el cierre en el servidor.',
    );
    expect(client.getQueryCache().getAll()).toHaveLength(0);
    expect(accessTokenStore.get()).toBeNull();
    expect(logout).toHaveBeenCalledOnce();
  });

  it('loads scoped warehouses once and remembers the selected ID', async () => {
    const fetchMock = mockSession();
    const { user } = renderApp('/inventory/stock');
    const option = await screen.findByRole('option', { name: 'Central' });
    const selector = screen.getByRole('combobox', { name: 'Bodega' });

    expect(screen.queryByRole('option', { name: 'Outside scope' })).not.toBeInTheDocument();
    await user.selectOptions(selector, option);
    expect(selector).toHaveValue(WAREHOUSES[0]?.id);
    expect(window.localStorage.getItem('inventory.warehouseId')).toBe(WAREHOUSES[0]?.id);
    expect(
      fetchMock.mock.calls.filter(([url]) => String(url).endsWith('/warehouses')),
    ).toHaveLength(1);
  });
});
