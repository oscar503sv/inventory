import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { App } from '@/app/App';
import { appRoutes } from '@/app/router';
import { accessTokenStore } from '@/shared/api/client';
import { createQueryClient } from '@/shared/query/query-client';

const WAREHOUSE = 'ca731534-e4a7-48eb-b766-4df1bb021699';
const PRODUCT = 'a93e8e93-5001-44b6-80f0-31a8990f2724';
const USER = '971bd938-7970-40d6-8c8d-e1be4734f238';
const BASE = '/inventory/movements';

function result(status: number) {
  return Response.json(
    {
      id: '4f1e5d64-3ea5-4e1f-9d3f-9b2f7b1c0a11',
      movementNumber: 'ENT-QA',
      movementType: 'Entry',
      warehouseId: WAREHOUSE,
      destinationWarehouseId: null,
      status: 'Confirmed',
      createdBy: USER,
      createdAtUtc: '2025-01-03T15:00:00Z',
      notes: '',
      lines: [{ productId: PRODUCT, quantity: 1.25, unitCost: 0 }],
    },
    { status },
  );
}

function open(path = BASE + '/new-entry', replies: Array<() => Response | Promise<Response>> = []) {
  const writes: unknown[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn<typeof fetch>(async (input, init) => {
      const url = new URL(String(input), location.origin);
      const pageSize = Number(url.searchParams.get('pageSize') ?? '20');
      if (init?.method === 'POST' && url.pathname.startsWith('/api/v1/inventory/')) {
        writes.push(JSON.parse(String(init.body)) as unknown);
        return replies.shift()?.() ?? result(201);
      }
      switch (url.pathname) {
        case '/api/v1/auth/refresh':
          return Response.json({ accessToken: 'testing', userId: USER });
        case '/api/v1/users/me':
          return Response.json({
            id: USER,
            email: 'user@example.test',
            userName: 'tester',
            fullName: 'Test',
            permissions: [
              'inventory.read',
              'inventory.entry.create',
              'inventory.exit.create',
              'inventory.adjust.create',
            ],
            warehouseIds: [WAREHOUSE],
            hasAllWarehousesAccess: false,
          });
        case '/api/v1/warehouses':
          return Response.json([
            { id: WAREHOUSE, name: 'Central', status: 'Active' },
            { id: PRODUCT, name: 'Otra bodega', status: 'Active' },
          ]);
        default:
          return Response.json({ items: [], page: 1, pageSize, totalCount: 0, totalPages: 0 });
      }
    }),
  );
  const user = userEvent.setup();
  const client = createQueryClient();
  const router = createMemoryRouter(appRoutes, { initialEntries: [path] });
  render(<App appRouter={router} client={client} />);
  return { user, client, writes };
}

async function fill(user: ReturnType<typeof userEvent.setup>, quantity = '1,25') {
  await user.click(await screen.findByRole('button', { name: /Bodega Selecciona/ }));
  await user.click(
    await within(await screen.findByRole('listbox', { name: 'Bodega' })).findByRole('option', {
      name: 'Central',
    }),
  );
  await user.type(screen.getByRole('textbox', { name: 'ID de producto' }), PRODUCT);
  await user.type(screen.getByRole('textbox', { name: 'Cantidad' }), quantity);
}

afterEach(() => {
  vi.unstubAllGlobals();
  accessTokenStore.clear();
});

describe('movement write flows', () => {
  it('prevents double-submit, resets after 201, invalidates inventory and issues a new key', async () => {
    let finish!: (response: Response) => void;
    const pending = new Promise<Response>((resolve) => {
      finish = resolve;
    });
    const { user, client, writes } = open(undefined, [() => pending]);
    const invalidate = vi.spyOn(client, 'invalidateQueries');
    await fill(user);
    await user.dblClick(screen.getByRole('button', { name: 'Registrar movimiento' }));
    expect(writes).toHaveLength(1);
    expect(screen.getByRole('button', { name: 'Registrando…' })).toBeDisabled();
    finish(result(201));
    expect(await screen.findByRole('link', { name: 'Ver movimiento' })).toHaveAttribute(
      'href',
      expect.stringContaining('?movement='),
    );
    expect(screen.getByRole('textbox', { name: 'Cantidad' })).toHaveValue('');
    for (const scope of ['stock', 'movements', 'kardex']) {
      expect(invalidate).toHaveBeenCalledWith({ queryKey: ['inventory', scope] });
    }
    await fill(user);
    await user.click(screen.getByRole('button', { name: 'Registrar movimiento' }));
    expect(writes).toHaveLength(2);
    expect(writes[0]).not.toEqual(writes[1]);
  });

  it.each(['network', 503, 409] as const)(
    'keeps payload and UUID on %s and handles a replay in English',
    async (failure) => {
      const { user, writes } = open(undefined, [
        () => {
          if (failure === 'network') throw new TypeError('offline');
          return Response.json({ detail: 'private' }, { status: failure });
        },
        () => result(200),
      ]);
      await fill(user);
      await user.click(screen.getByRole('button', { name: 'Registrar movimiento' }));
      const alert = await screen.findByRole('alert');
      expect(alert).toHaveFocus();
      expect(screen.queryByText('private')).toBeNull();
      expect(screen.getByRole('textbox', { name: 'Cantidad' })).toBeDisabled();
      await user.selectOptions(screen.getByRole('combobox', { name: 'Idioma' }), 'en');
      await user.click(screen.getByRole('button', { name: 'Retry movement' }));
      expect(await screen.findByText('Movement ENT-QA was already registered.')).toBeVisible();
      expect(writes).toEqual([writes[0], writes[0]]);
    },
  );

  it('only rotates a rejected UUID after the canonical payload changes', async () => {
    const { user, writes } = open(undefined, [
      () =>
        Response.json(
          { detail: 'This idempotency key was already used with a different request.' },
          { status: 409 },
        ),
    ]);
    await fill(user);
    await user.click(screen.getByRole('button', { name: 'Registrar movimiento' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('La clave ya está asociada');
    const quantity = screen.getByRole('textbox', { name: 'Cantidad' });
    await user.type(quantity, '0');
    await user.click(screen.getByRole('button', { name: 'Registrar movimiento' }));
    expect(writes).toHaveLength(1);
    await user.clear(quantity);
    await user.type(quantity, '2');
    await user.click(screen.getByRole('button', { name: 'Registrar movimiento' }));
    expect(await screen.findByText('Se registró el movimiento ENT-QA.')).toBeVisible();
    const [first, second] = writes;
    expect(first).toEqual(expect.objectContaining({ idempotencyKey: expect.any(String) }));
    expect(second).not.toMatchObject({
      idempotencyKey: (first as { idempotencyKey: string }).idempotencyKey,
    });
  });

  it.each([400, 422])('maps %s field errors and focuses the field', async (status) => {
    const { user } = open(undefined, [
      () =>
        Response.json({ errors: { 'Lines[0].Quantity': ['Private backend message'] } }, { status }),
    ]);
    await fill(user);
    await user.click(screen.getByRole('button', { name: 'Registrar movimiento' }));
    const field = screen.getByRole('textbox', { name: 'Cantidad' });
    await waitFor(() => expect(field).toHaveFocus());
    expect(field).toHaveAccessibleDescription('Revisa este valor y vuelve a intentarlo.');
    expect(screen.queryByText('Private backend message')).toBeNull();
  });

  it.each([
    [400, 'mystery', /Revisa las líneas/],
    [403, 'private', /No tienes permiso/],
    [404, 'Warehouse was not found.', /No se encontró una bodega seleccionada/],
    [422, 'Insufficient available stock.', /existencias disponibles no cubren/],
    [429, 'private', /Reintenta en 1 s/],
  ] as const)('localizes form alert for %s (%s)', async (status, detail, message) => {
    const { user, writes } = open(undefined, [
      () =>
        Response.json(
          { detail },
          { status, headers: status === 429 ? { 'Retry-After': '1' } : undefined },
        ),
    ]);
    await fill(user);
    await user.click(screen.getByRole('button', { name: 'Registrar movimiento' }));
    expect(
      (await screen.findAllByRole('alert')).some((node) => message.test(node.textContent ?? '')),
    ).toBe(true);
    if (status === 429) {
      expect(screen.getByRole('button', { name: 'Registrar movimiento' })).toBeDisabled();
      await waitFor(
        () => expect(screen.getByRole('button', { name: 'Registrar movimiento' })).toBeEnabled(),
        { timeout: 1800 },
      );
      await user.click(screen.getByRole('button', { name: 'Registrar movimiento' }));
      expect(writes).toEqual([writes[0], writes[0]]);
    }
  });

  it('focuses invalid controls and added or remaining lines without submitting from Enter', async () => {
    const { user, writes } = open();
    await user.click(await screen.findByRole('button', { name: 'Registrar movimiento' }));
    expect(screen.getByRole('button', { name: /Bodega Selecciona/ })).toHaveFocus();
    await user.click(screen.getByRole('button', { name: 'Agregar línea' }));
    const second = screen.getByRole('group', { name: 'Línea 2' });
    expect(within(second).getByRole('textbox', { name: 'ID de producto' })).toHaveFocus();
    await user.keyboard('{Enter}');
    expect(writes).toHaveLength(0);
    await user.click(within(second).getByRole('button', { name: 'Quitar línea 2' }));
    await waitFor(() =>
      expect(
        within(screen.getByRole('group', { name: 'Línea 1' })).getByRole('textbox', {
          name: 'ID de producto',
        }),
      ).toHaveFocus(),
    );
  });

  it('hides unauthorized choices and returns 403 for a direct route', async () => {
    const { user } = open(BASE);
    await user.click(await screen.findByRole('button', { name: 'Nuevo movimiento' }));
    expect(screen.getByRole('menuitem', { name: 'Nueva entrada' })).toBeVisible();
    expect(screen.queryByRole('menuitem', { name: 'Nueva transferencia' })).toBeNull();
  });

  it('rejects a direct route without its write permission', async () => {
    open(BASE + '/new-transfer');
    expect(await screen.findByRole('heading', { name: /Acceso denegado/ })).toBeVisible();
  });
});
