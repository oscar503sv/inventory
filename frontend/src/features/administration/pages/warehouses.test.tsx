import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { App } from '@/app/App';
import { appRoutes } from '@/app/router';
import { accessTokenStore } from '@/shared/api/client';
import { createQueryClient } from '@/shared/query/query-client';

import type { Warehouse } from '../warehouses/api';

const BASE = '/administration/warehouses';
const USER = '971bd938-7970-40d6-8c8d-e1be4734f238';
const CENTRAL: Warehouse = {
  id: 'ca731534-e4a7-48eb-b766-4df1bb021699',
  code: 'CENT',
  name: 'Central',
  address: 'Calle 1',
  status: 'Active',
};
const NORTH: Warehouse = {
  id: 'ccb87ee8-e19f-4018-9bc8-6d9317415805',
  code: 'NORTE',
  name: 'Bodega Norte',
  address: 'Calle 2',
  status: 'Inactive',
};
const NEW_ID = '11111111-1111-4111-8111-111111111111';

interface MockOptions {
  warehouses?: Warehouse[];
  permissions?: string[];
  warehouseIds?: string[];
  hasAllWarehousesAccess?: boolean;
  getReplies?: Array<() => Response | Promise<Response>>;
  writeReplies?: Array<() => Response | Promise<Response>>;
}

interface LoggedRequest {
  method: string;
  pathname: string;
  search: string;
  body: unknown;
}

function open(path = BASE, options: MockOptions = {}) {
  const state = {
    warehouses: (options.warehouses ?? [CENTRAL]).map((warehouse) => ({ ...warehouse })),
  };
  const permissions = options.permissions ?? ['inventory.read', 'users.manage'];
  const hasAllWarehousesAccess = options.hasAllWarehousesAccess ?? true;
  const warehouseIds = options.warehouseIds ?? state.warehouses.map(({ id }) => id);
  const getReplies = [...(options.getReplies ?? [])];
  const writeReplies = [...(options.writeReplies ?? [])];
  const requests: LoggedRequest[] = [];
  const writes: LoggedRequest[] = [];

  vi.stubGlobal(
    'fetch',
    vi.fn<typeof fetch>(async (input, init) => {
      const url = new URL(String(input), location.origin);
      const method = init?.method ?? 'GET';
      const body =
        init?.body === undefined ? undefined : (JSON.parse(String(init.body)) as unknown);
      const entry = { method, pathname: url.pathname, search: url.search, body };
      requests.push(entry);

      if (url.pathname === '/api/v1/auth/refresh')
        return Response.json({ accessToken: 'testing', userId: USER });
      if (url.pathname === '/api/v1/users/me')
        return Response.json({
          id: USER,
          email: 'user@example.test',
          userName: 'tester',
          fullName: 'Test User',
          permissions,
          warehouseIds,
          hasAllWarehousesAccess,
        });
      if (url.pathname === '/api/v1/warehouses' && method === 'GET') {
        const reply = getReplies.shift();
        if (reply) return reply();
        return Response.json(state.warehouses);
      }
      if (url.pathname === '/api/v1/warehouses' && method === 'POST') {
        writes.push(entry);
        const reply = writeReplies.shift();
        if (reply) return reply();
        const payload = body as { code: string; name: string; address: string };
        const created: Warehouse = {
          id: NEW_ID,
          code: payload.code.trim().toUpperCase(),
          name: payload.name.trim(),
          address: payload.address.trim(),
          status: 'Active',
        };
        state.warehouses = [...state.warehouses, created];
        return Response.json(created);
      }
      if (url.pathname.startsWith('/api/v1/warehouses/') && method === 'PUT') {
        writes.push(entry);
        const reply = writeReplies.shift();
        if (reply) return reply();
        const id = decodeURIComponent(url.pathname.split('/').pop() ?? '');
        const existing = state.warehouses.find((warehouse) => warehouse.id === id);
        if (!existing)
          return Response.json({ detail: 'Warehouse was not found.' }, { status: 404 });
        const payload = body as { name: string; address: string };
        const updated: Warehouse = {
          ...existing,
          name: payload.name.trim(),
          address: payload.address.trim(),
        };
        state.warehouses = state.warehouses.map((warehouse) =>
          warehouse.id === id ? updated : warehouse,
        );
        return Response.json(updated);
      }
      return new Response(null, { status: 404 });
    }),
  );

  const router = createMemoryRouter(appRoutes, { initialEntries: [path] });
  const client = createQueryClient();
  const user = userEvent.setup();
  const view = render(<App appRouter={router} client={client} />);
  return { user, router, client, state, requests, writes, unmount: view.unmount };
}

async function fillCreate(
  user: ReturnType<typeof userEvent.setup>,
  values: { code?: string; name?: string; address?: string } = {},
) {
  const dialog = await screen.findByRole('dialog', { name: 'Nueva bodega' });
  if (values.code !== undefined)
    await user.type(within(dialog).getByRole('textbox', { name: 'Código' }), values.code);
  if (values.name !== undefined)
    await user.type(within(dialog).getByRole('textbox', { name: 'Nombre' }), values.name);
  if (values.address)
    await user.type(
      within(dialog).getByRole('textbox', { name: 'Dirección (opcional)' }),
      values.address,
    );
  return dialog;
}

afterEach(() => {
  vi.unstubAllGlobals();
  accessTokenStore.clear();
});

describe('warehouse administration', () => {
  it('shows loading then the empty state', async () => {
    let resolve!: (response: Response) => void;
    open(BASE, {
      getReplies: [
        () =>
          new Promise<Response>((complete) => {
            resolve = complete;
          }),
      ],
    });
    expect(await screen.findByRole('table', { name: 'Bodegas' })).toHaveAttribute(
      'aria-busy',
      'true',
    );
    await act(async () => resolve(Response.json([])));
    expect(await screen.findByText('No hay bodegas disponibles en tu alcance.')).toBeVisible();
  });

  it('localizes query errors, retries, and distinguishes filtered empty states', async () => {
    const { user } = open(BASE, {
      getReplies: [
        () => Response.json({ detail: 'Private failure' }, { status: 503 }),
        () => Response.json([CENTRAL]),
      ],
    });
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'El servidor no pudo completar la operación. Inténtalo más tarde.',
    );
    expect(screen.queryByText('Private failure')).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Reintentar' }));
    expect(await screen.findByRole('cell', { name: 'Central' })).toBeVisible();
    await user.type(screen.getByRole('searchbox', { name: 'Buscar' }), 'zzz');
    expect(
      await screen.findByText('Ninguna bodega coincide con estos filtros.', {}, { timeout: 2000 }),
    ).toBeVisible();
  });

  it('renders DTO columns and status badges, filters by search and status with URL sync', async () => {
    const { user, router } = open(BASE, { warehouses: [CENTRAL, NORTH] });
    const table = await screen.findByRole('table', { name: 'Bodegas' });
    expect(within(table).getByRole('columnheader', { name: 'Código' })).toBeVisible();
    expect(within(table).getByRole('columnheader', { name: 'Nombre' })).toBeVisible();
    expect(within(table).getByRole('columnheader', { name: 'Dirección' })).toBeVisible();
    expect(within(table).getByRole('columnheader', { name: 'Estado' })).toBeVisible();
    expect(await within(table).findByText('CENT')).toBeVisible();
    expect(within(table).getByText('Activa')).toBeVisible();
    expect(within(table).getByText('Inactiva')).toBeVisible();
    expect(within(table).getAllByText(/Calle/)).toHaveLength(2);

    await user.type(screen.getByRole('searchbox', { name: 'Buscar' }), 'norte');
    await waitFor(() => expect(router.state.location.search).toContain('q=norte'), {
      timeout: 2000,
    });
    expect(within(table).queryByText('Central')).toBeNull();
    expect(within(table).getByText('Bodega Norte')).toBeVisible();

    await user.selectOptions(screen.getByRole('combobox', { name: 'Estado' }), 'Active');
    expect(router.state.location.search).toContain('status=Active');
    expect(await screen.findByText('Ninguna bodega coincide con estos filtros.')).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Restablecer filtros' }));
    expect(router.state.location.search).toBe('');
    expect(await within(table).findByText('Central')).toBeVisible();
    expect(within(table).getByText('Bodega Norte')).toBeVisible();
  });

  it('restores filters from a shared URL deep link', async () => {
    open(BASE + '?q=calle+2&status=Inactive', { warehouses: [CENTRAL, NORTH] });
    const table = await screen.findByRole('table', { name: 'Bodegas' });
    expect(await within(table).findByText('Bodega Norte')).toBeVisible();
    expect(within(table).queryByText('Central')).toBeNull();
    expect(screen.getByRole('searchbox', { name: 'Buscar' })).toHaveValue('calle 2');
    expect(screen.getByRole('combobox', { name: 'Estado' })).toHaveValue('Inactive');
  });

  it('only shows warehouses in the user scope and hides write actions without users.manage', async () => {
    open(BASE, {
      warehouses: [CENTRAL, NORTH],
      permissions: ['inventory.read'],
      hasAllWarehousesAccess: false,
      warehouseIds: [CENTRAL.id],
    });
    expect(await screen.findByRole('cell', { name: 'Central' })).toBeVisible();
    expect(screen.queryByText('Bodega Norte')).toBeNull();
    expect(screen.queryByRole('link', { name: 'Nueva bodega' })).toBeNull();
    expect(screen.queryByRole('link', { name: /Editar/ })).toBeNull();
    expect(screen.queryByRole('columnheader', { name: 'Acciones' })).toBeNull();
  });

  it('blocks direct write URLs and the route without the required permissions', async () => {
    open(BASE + '?new=1', { permissions: ['inventory.read'] });
    const dialog = await screen.findByRole('dialog', { name: 'Nueva bodega' });
    expect(within(dialog).getByRole('alert')).toHaveTextContent(
      'No tienes permisos para administrar bodegas.',
    );
    expect(within(dialog).queryByRole('button', { name: 'Crear bodega' })).toBeNull();
  });

  it('shows a 403 page for a direct route without inventory.read and a 403 query error', async () => {
    const first = open(BASE, { permissions: ['products.read'] });
    expect(await screen.findByRole('heading', { name: '403 · Acceso denegado' })).toBeVisible();
    expect(first.requests.some(({ pathname }) => pathname === '/api/v1/warehouses')).toBe(false);
    first.unmount();
    vi.unstubAllGlobals();
    accessTokenStore.clear();

    open(BASE, { getReplies: [() => new Response(null, { status: 403 })] });
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'No tienes permisos para realizar esta acción.',
    );
    expect(screen.queryByRole('button', { name: 'Reintentar' })).toBeNull();
  });

  it('creates a warehouse from a linkable drawer, sends a trimmed payload and updates list and selector', async () => {
    let finish!: (response: Response) => void;
    const pending = new Promise<Response>((resolve) => {
      finish = resolve;
    });
    const { user, router, client, state, writes } = open(BASE + '?new=1', {
      writeReplies: [() => pending],
    });
    const invalidate = vi.spyOn(client, 'invalidateQueries');
    const dialog = await screen.findByRole('dialog', { name: 'Nueva bodega' });
    expect(within(dialog).getByRole('heading', { name: 'Nueva bodega' })).toHaveFocus();

    await user.click(within(dialog).getByRole('button', { name: 'Crear bodega' }));
    expect(within(dialog).getByRole('textbox', { name: 'Código' })).toHaveFocus();
    expect(within(dialog).getByText('Ingresa un código.')).toBeVisible();
    expect(within(dialog).getByText('Ingresa un nombre.')).toBeVisible();
    expect(writes).toHaveLength(0);

    await fillCreate(user, {
      code: '  norte ',
      name: '  Bodega Norte  ',
      address: '  Calle 5  ',
    });
    await user.dblClick(within(dialog).getByRole('button', { name: 'Crear bodega' }));
    await waitFor(() => expect(writes).toHaveLength(1));
    expect(writes[0]).toMatchObject({
      method: 'POST',
      pathname: '/api/v1/warehouses',
      body: { code: 'norte', name: 'Bodega Norte', address: 'Calle 5' },
    });
    expect(within(dialog).getByRole('button', { name: 'Guardando…' })).toBeDisabled();
    expect(within(dialog).getByRole('textbox', { name: 'Nombre' })).toBeDisabled();

    const created: Warehouse = {
      id: NEW_ID,
      code: 'NORTE',
      name: 'Bodega Norte',
      address: 'Calle 5',
      status: 'Active',
    };
    state.warehouses = [...state.warehouses, created];
    finish(Response.json(created));

    expect(await screen.findByText('Se creó la bodega NORTE.')).toHaveAttribute('role', 'status');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(router.state.location.search).toBe('');
    expect(await screen.findByRole('cell', { name: 'NORTE' })).toBeVisible();
    expect(await screen.findByRole('option', { name: 'Bodega Norte' })).toBeVisible();
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['warehouse-scope'] });
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['inventory'] });
  });

  it('edits a warehouse from a URL deep link, keeps code read-only and sends PUT payload', async () => {
    const { user, router, writes } = open(BASE + '?warehouse=' + CENTRAL.id);
    const dialog = await screen.findByRole('dialog', { name: 'Editar bodega' });
    expect(await within(dialog).findByText('CENT')).toBeVisible();
    expect(within(dialog).queryByRole('textbox', { name: 'Código' })).toBeNull();
    const name = within(dialog).getByRole('textbox', { name: 'Nombre' });
    const address = within(dialog).getByRole('textbox', { name: 'Dirección (opcional)' });
    expect(name).toHaveValue('Central');
    expect(address).toHaveValue('Calle 1');

    await user.clear(name);
    await user.type(name, 'Central Renovada');
    await user.clear(address);
    await user.type(address, 'Calle 9');
    await user.click(within(dialog).getByRole('button', { name: 'Guardar cambios' }));

    expect(await screen.findByText('Se actualizó la bodega CENT.')).toHaveAttribute(
      'role',
      'status',
    );
    expect(writes).toEqual([
      {
        method: 'PUT',
        pathname: '/api/v1/warehouses/' + CENTRAL.id,
        search: '',
        body: { name: 'Central Renovada', address: 'Calle 9' },
      },
    ]);
    expect(await screen.findByRole('cell', { name: 'Central Renovada' })).toBeVisible();
    expect(await screen.findByRole('option', { name: 'Central Renovada' })).toBeVisible();
    await waitFor(() => expect(router.state.location.search).toBe(''));
  });

  it('opens and closes the edit drawer from the row link with Escape and restores focus', async () => {
    const { user, router } = open(BASE);
    const edit = await screen.findByRole('link', { name: 'Editar Central' });
    await user.click(edit);
    expect(router.state.location.search).toBe('?warehouse=' + CENTRAL.id);
    const dialog = await screen.findByRole('dialog', { name: 'Editar bodega' });
    expect(within(dialog).getByRole('heading', { name: 'Editar bodega' })).toHaveFocus();
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(router.state.location.search).toBe('');
    await waitFor(() => expect(edit).toHaveFocus());
  });

  it('shows validation messages for overlong fields without sending the form', async () => {
    const { user, writes } = open(BASE + '?new=1');
    const dialog = await fillCreate(user, {
      code: 'A'.repeat(33),
      name: 'B'.repeat(257),
      address: 'C'.repeat(513),
    });
    await user.click(within(dialog).getByRole('button', { name: 'Crear bodega' }));
    expect(await within(dialog).findByText('Usa 32 caracteres o menos.')).toBeVisible();
    expect(within(dialog).getByText('Usa 256 caracteres o menos.')).toBeVisible();
    expect(within(dialog).getByText('Usa 512 caracteres o menos.')).toBeVisible();
    expect(within(dialog).getByRole('textbox', { name: 'Código' })).toHaveFocus();
    expect(writes).toHaveLength(0);
  });

  it('maps 409 duplicate code and concurrency failures to localized messages and keeps values', async () => {
    const { user, writes } = open(BASE + '?new=1', {
      writeReplies: [
        () =>
          Response.json(
            { detail: "A warehouse with code 'NORTE' already exists." },
            { status: 409 },
          ),
        () => Response.json({ detail: 'Concurrency conflict.' }, { status: 409 }),
      ],
    });
    const dialog = await fillCreate(user, {
      code: 'norte',
      name: 'Bodega Norte',
      address: 'Calle 5',
    });
    await user.click(within(dialog).getByRole('button', { name: 'Crear bodega' }));
    const code = within(dialog).getByRole('textbox', { name: 'Código' });
    await waitFor(() => expect(code).toHaveFocus());
    expect(code).toHaveAccessibleDescription('Ya existe una bodega con ese código.');
    expect(within(dialog).queryByText(/already exists/)).toBeNull();
    expect(within(dialog).getByRole('textbox', { name: 'Nombre' })).toHaveValue('Bodega Norte');

    await user.click(within(dialog).getByRole('button', { name: 'Crear bodega' }));
    const alert = await within(dialog).findByRole('alert');
    expect(alert).toHaveTextContent(
      'Otra operación modificó los datos. Recarga la página e inténtalo de nuevo.',
    );
    await waitFor(() => expect(alert).toHaveFocus());
    expect(within(dialog).queryByText('Concurrency conflict.')).toBeNull();
    expect(writes).toHaveLength(2);
  });

  it('maps a duplicate name conflict to the name field', async () => {
    const { user } = open(BASE + '?new=1', {
      writeReplies: [
        () =>
          Response.json(
            { detail: "A warehouse named 'Bodega Norte' already exists." },
            { status: 409 },
          ),
      ],
    });
    const dialog = await fillCreate(user, {
      code: 'norte',
      name: 'Bodega Norte',
      address: '',
    });
    await user.click(within(dialog).getByRole('button', { name: 'Crear bodega' }));
    const name = within(dialog).getByRole('textbox', { name: 'Nombre' });
    await waitFor(() => expect(name).toHaveFocus());
    expect(name).toHaveAccessibleDescription('Ya existe una bodega con ese nombre.');
  });

  it.each([400, 422])('maps %s field errors to the field and focuses it', async (status) => {
    const { user, writes } = open(BASE + '?new=1', {
      writeReplies: [
        () => Response.json({ errors: { Name: ['Private backend message'] } }, { status }),
      ],
    });
    const dialog = await fillCreate(user, {
      code: 'norte',
      name: 'Bodega Norte',
      address: '',
    });
    await user.click(within(dialog).getByRole('button', { name: 'Crear bodega' }));
    const name = within(dialog).getByRole('textbox', { name: 'Nombre' });
    await waitFor(() => expect(name).toHaveFocus());
    expect(name).toHaveAccessibleDescription('Revisa este valor y vuelve a intentarlo.');
    expect(within(dialog).queryByText('Private backend message')).toBeNull();
    expect(writes).toHaveLength(1);
  });

  it('shows not found for an unknown URL warehouse id', async () => {
    open(BASE + '?warehouse=' + NEW_ID);
    const dialog = await screen.findByRole('dialog', { name: 'Editar bodega' });
    expect(await within(dialog).findByRole('alert')).toHaveTextContent(
      'La bodega no existe o está fuera de tu alcance.',
    );
  });

  it('updates the selector after refresh, marks inactive warehouses and falls back if unavailable', async () => {
    window.localStorage.setItem('inventory.warehouseId', CENTRAL.id);
    const { client, state } = open(BASE, { warehouses: [CENTRAL, NORTH] });
    const selector = await screen.findByRole('combobox', { name: 'Bodega' });
    await waitFor(() => expect(selector).toHaveValue(CENTRAL.id));
    expect(await screen.findByRole('option', { name: 'Central' })).toBeVisible();

    state.warehouses = [{ ...CENTRAL, status: 'Inactive' }, NORTH];
    await act(async () => {
      await client.invalidateQueries({ queryKey: ['warehouse-scope'] });
    });
    expect(await screen.findByRole('option', { name: 'Central (Inactiva)' })).toBeVisible();
    expect(selector).toHaveValue(CENTRAL.id);
    expect(await screen.findByText('Central (Inactiva)', { selector: 'span' })).toBeVisible();

    state.warehouses = [NORTH];
    await act(async () => {
      await client.invalidateQueries({ queryKey: ['warehouse-scope'] });
    });
    await waitFor(() => expect(selector).toHaveValue(''));
    expect(
      await screen.findByText('Todas las bodegas disponibles', { selector: 'span' }),
    ).toBeVisible();
    expect(screen.queryByText('Central')).toBeNull();
  });

  it('switches all warehouse strings between Spanish and English', async () => {
    const { user } = open(BASE + '?new=1');
    const dialog = await screen.findByRole('dialog', { name: 'Nueva bodega' });
    await user.click(within(dialog).getByRole('button', { name: 'Crear bodega' }));
    expect(within(dialog).getByText('Ingresa un código.')).toBeVisible();
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

    await user.selectOptions(screen.getByRole('combobox', { name: 'Idioma' }), 'en');
    expect(await screen.findByRole('heading', { name: 'Warehouses' })).toBeVisible();
    expect(screen.getByRole('link', { name: 'New warehouse' })).toBeVisible();
    expect(screen.getByRole('searchbox', { name: 'Search' })).toBeVisible();
    expect(screen.getByRole('combobox', { name: 'Status' })).toBeVisible();
    expect(screen.getByRole('columnheader', { name: 'Code' })).toBeVisible();
    expect(await screen.findByText('Active', { selector: 'span' })).toBeVisible();

    await user.click(screen.getByRole('link', { name: 'New warehouse' }));
    const englishDialog = await screen.findByRole('dialog', { name: 'New warehouse' });
    await user.click(within(englishDialog).getByRole('button', { name: 'Create warehouse' }));
    expect(within(englishDialog).getByText('Enter a code.')).toBeVisible();
    expect(within(englishDialog).getByRole('textbox', { name: 'Name' })).toBeVisible();
  });
});
