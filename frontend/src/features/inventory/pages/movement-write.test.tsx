import { webcrypto } from 'node:crypto';

import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { App } from '@/app/App';
import { appRoutes } from '@/app/router';
import { accessTokenStore } from '@/shared/api/client';
import { createQueryClient } from '@/shared/query/query-client';
import { WAREHOUSE_IDS, warehouseFixture } from '@/test/warehouses';

import type { MovementType } from '../api/inventory';
import '@/features/inventory/pages/MovementFormPage';
import '@/features/inventory/pages/MovementsPage';

const WAREHOUSE = WAREHOUSE_IDS.central;
const OTHER_WAREHOUSE = WAREHOUSE_IDS.north;
const PRODUCT = 'a93e8e93-5001-44b6-80f0-31a8990f2724';
const USER = '971bd938-7970-40d6-8c8d-e1be4734f238';
const BASE = '/inventory/movements';

function result(status: number, kind: MovementType = 'Entry') {
  return Response.json(
    {
      id: '4f1e5d64-3ea5-4e1f-9d3f-9b2f7b1c0a11',
      movementNumber: 'ENT-QA',
      movementType: kind,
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

function open(
  path = BASE + '/new-entry',
  replies: Array<() => Response | Promise<Response>> = [],
  options?: { canTransfer?: boolean; failsRefresh?: boolean },
) {
  const writes: unknown[] = [];
  let refreshes = 0;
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
          if (++refreshes > 1 && options?.failsRefresh) return new Response(null, { status: 401 });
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
              ...(options?.canTransfer ? ['inventory.transfer.create'] : []),
            ],
            warehouseIds: [WAREHOUSE, OTHER_WAREHOUSE],
            hasAllWarehousesAccess: false,
          });
        case '/api/v1/warehouses':
          return Response.json([
            warehouseFixture({ id: WAREHOUSE, name: 'Central' }),
            warehouseFixture({
              id: OTHER_WAREHOUSE,
              code: 'OTRA',
              name: 'Otra bodega',
              address: 'Calle 2',
            }),
          ]);
        default:
          return Response.json({ items: [], page: 1, pageSize, totalCount: 0, totalPages: 0 });
      }
    }),
  );
  const user = userEvent.setup({ delay: null });
  const client = createQueryClient();
  const router = createMemoryRouter(appRoutes, { initialEntries: [path] });
  const { unmount } = render(<App appRouter={router} client={client} />);
  return { user, client, writes, unmount };
}

async function chooseWarehouse(
  user: ReturnType<typeof userEvent.setup>,
  label: string,
  name: string,
) {
  await user.click(await screen.findByRole('button', { name: new RegExp('^' + label + ' ') }));
  await user.click(
    await within(await screen.findByRole('listbox', { name: label })).findByRole('option', {
      name,
    }),
  );
}

async function fillLine(
  user: ReturnType<typeof userEvent.setup>,
  quantity: string,
  label = 'Cantidad',
) {
  await user.type(screen.getByRole('textbox', { name: 'ID de producto' }), PRODUCT);
  await user.type(screen.getByRole('textbox', { name: label }), quantity);
}

async function fill(user: ReturnType<typeof userEvent.setup>, quantity = '1,25') {
  await chooseWarehouse(user, 'Bodega', 'Central');
  await fillLine(user, quantity);
}

function savedAttempts() {
  return Object.keys(sessionStorage).filter((key) =>
    key.startsWith('inventory.movementAttempt.v1:'),
  );
}

beforeEach(() => {
  vi.stubGlobal('crypto', webcrypto);
});

afterEach(() => {
  vi.unstubAllGlobals();
  accessTokenStore.clear();
  sessionStorage.clear();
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
    await waitFor(() => expect(writes).toHaveLength(1));
    expect(savedAttempts()).toHaveLength(1);
    expect(screen.getByRole('button', { name: 'Registrando…' })).toBeDisabled();
    finish(result(201));
    expect(await screen.findByRole('link', { name: 'Ver movimiento' })).toHaveAttribute(
      'href',
      expect.stringContaining('?movement='),
    );
    expect(screen.getByRole('textbox', { name: 'Cantidad' })).toHaveValue('');
    expect(savedAttempts()).toHaveLength(0);
    for (const scope of ['stock', 'movements', 'kardex']) {
      expect(invalidate).toHaveBeenCalledWith({ queryKey: ['inventory', scope] });
    }
    await fill(user);
    await user.click(screen.getByRole('button', { name: 'Registrar movimiento' }));
    await waitFor(() => expect(writes).toHaveLength(2));
    expect(writes[0]).not.toEqual(writes[1]);
  });

  it.each(['network', 503, 409] as const)(
    'keeps payload and UUID on %s and handles a replay in English',
    async (failure) => {
      const { user, writes, client } = open(undefined, [
        () => {
          if (failure === 'network') throw new TypeError('offline');
          return Response.json({ detail: 'private' }, { status: failure });
        },
        () => result(200),
      ]);
      const invalidate = vi.spyOn(client, 'invalidateQueries');
      await fill(user);
      await user.click(screen.getByRole('button', { name: 'Registrar movimiento' }));
      const alert = await screen.findByRole('alert');
      expect(alert).toHaveFocus();
      if (failure === 409)
        expect(invalidate).toHaveBeenCalledWith({ queryKey: ['inventory', 'stock'] });
      expect(screen.queryByText('private')).toBeNull();
      expect(screen.getByRole('textbox', { name: 'Cantidad' })).toBeDisabled();
      await user.selectOptions(screen.getByRole('combobox', { name: 'Idioma' }), 'en');
      await user.click(screen.getByRole('button', { name: 'Retry movement' }));
      expect(await screen.findByText('Movement ENT-QA was already registered.')).toBeVisible();
      await waitFor(() => expect(writes).toEqual([writes[0], writes[0]]));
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
    await waitFor(() => expect(quantity).toBeEnabled());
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
    expect(savedAttempts()).toHaveLength(0);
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
      await act(async () => {
        await new Promise((resolve) => setTimeout(resolve, 1100));
      });
      expect(screen.getByRole('button', { name: 'Registrar movimiento' })).toBeEnabled();
      await user.click(screen.getByRole('button', { name: 'Registrar movimiento' }));
      await waitFor(() => expect(writes).toEqual([writes[0], writes[0]]));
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

  it.each(['network', 'pending'] as const)(
    'restores a matching UUID after remount (%s)',
    async (state) => {
      let finish!: (response: Response) => void;
      const first = open(undefined, [
        () => {
          if (state === 'network') throw new TypeError('offline');
          return new Promise((resolve) => {
            finish = resolve;
          });
        },
      ]);
      await fill(first.user);
      await first.user.click(screen.getByRole('button', { name: 'Registrar movimiento' }));
      if (state === 'network') await screen.findByRole('button', { name: 'Reintentar movimiento' });
      await waitFor(() => expect(first.writes).toHaveLength(1));
      expect(savedAttempts()).toHaveLength(1);
      first.unmount();

      const second = open(undefined, [() => result(200)]);
      await fill(second.user, '1.2500');
      await second.user.click(screen.getByRole('button', { name: 'Registrar movimiento' }));
      expect(await screen.findByText('El movimiento ENT-QA ya estaba registrado.')).toBeVisible();
      expect(second.writes).toEqual(first.writes);
      expect(savedAttempts()).toHaveLength(0);
      if (state === 'pending') finish(result(201));
    },
  );

  it('reuses the in-memory UUID when session storage is blocked', async () => {
    const { user, writes } = open(undefined, [
      () => {
        throw new TypeError('offline');
      },
      () => result(200),
    ]);
    const storage = vi.spyOn(window, 'sessionStorage', 'get').mockImplementation(() => {
      throw new DOMException('Storage disabled', 'SecurityError');
    });
    try {
      await fill(user);
      await user.click(screen.getByRole('button', { name: 'Registrar movimiento' }));
      await user.click(await screen.findByRole('button', { name: 'Reintentar movimiento' }));
      expect(await screen.findByText('El movimiento ENT-QA ya estaba registrado.')).toBeVisible();
      expect(writes).toHaveLength(2);
      expect(writes[1]).toEqual(writes[0]);
    } finally {
      storage.mockRestore();
    }
  });

  it('keeps a previous uncertain fingerprint when different content is registered', async () => {
    const first = open(undefined, [
      () => {
        throw new TypeError('offline');
      },
    ]);
    await fill(first.user);
    await first.user.click(screen.getByRole('button', { name: 'Registrar movimiento' }));
    await screen.findByRole('button', { name: 'Reintentar movimiento' });
    const original = savedAttempts();
    first.unmount();

    const second = open();
    await fill(second.user, '2');
    await second.user.click(screen.getByRole('button', { name: 'Registrar movimiento' }));
    expect(await screen.findByText('Se registró el movimiento ENT-QA.')).toBeVisible();
    expect(second.writes[0]).not.toMatchObject({
      idempotencyKey: (first.writes[0] as { idempotencyKey: string }).idempotencyKey,
    });
    expect(savedAttempts()).toEqual(original);
  });

  it('requires confirmation before discarding an uncertain write and unlocks a new attempt', async () => {
    const { user, writes } = open(undefined, [
      () => {
        throw new TypeError('offline');
      },
    ]);
    await fill(user);
    await user.click(screen.getByRole('button', { name: 'Registrar movimiento' }));
    const discard = await screen.findByRole('button', { name: 'Descartar y empezar de nuevo' });
    await user.click(discard);
    const dialog = await screen.findByRole('alertdialog', { name: 'Descartar y empezar de nuevo' });
    expect(dialog).toHaveAccessibleDescription(/Revisa Movimientos/);
    const cancel = within(dialog).getByRole('button', { name: 'Cancelar' });
    expect(cancel).toHaveFocus();
    await user.keyboard('{Escape}');
    expect(savedAttempts()).toHaveLength(1);
    expect(screen.getByRole('textbox', { name: 'Cantidad' })).toBeDisabled();

    await user.click(discard);
    await user.click(await screen.findByRole('button', { name: 'Descartar intento' }));
    expect(screen.getByRole('textbox', { name: 'Cantidad' })).toBeEnabled();
    expect(savedAttempts()).toHaveLength(0);

    await fill(user);
    await user.click(screen.getByRole('button', { name: 'Registrar movimiento' }));
    expect(await screen.findByText('Se registró el movimiento ENT-QA.')).toBeVisible();
    expect(writes[1]).not.toMatchObject({
      idempotencyKey: (writes[0] as { idempotencyKey: string }).idempotencyKey,
    });
  });

  it('shows session expiry on login when the movement and refresh both return 401', async () => {
    const { user } = open(undefined, [() => new Response(null, { status: 401 })], {
      failsRefresh: true,
    });
    await fill(user);
    await user.click(screen.getByRole('button', { name: 'Registrar movimiento' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Tu sesión expiró.');
    expect(savedAttempts()).toHaveLength(0);
  });

  it('enforces different transfer warehouses, keeps lines on change and sends the transfer payload', async () => {
    const { user, writes } = open(BASE + '/new-transfer', [() => result(201, 'Transfer')], {
      canTransfer: true,
    });
    await chooseWarehouse(user, 'Bodega de origen', 'Central');
    await chooseWarehouse(user, 'Bodega de destino', 'Central');
    await fillLine(user, '2');
    await user.click(screen.getByRole('button', { name: 'Registrar movimiento' }));
    expect(await screen.findByText('Selecciona una bodega de destino distinta.')).toBeVisible();
    expect(writes).toHaveLength(0);
    await chooseWarehouse(user, 'Bodega de destino', 'Otra bodega');
    expect(screen.getByRole('status')).toHaveTextContent(/Cambió la bodega.*Revisa los productos/);
    expect(screen.getByRole('textbox', { name: 'Cantidad' })).toHaveValue('2');
    expect(screen.getByRole('textbox', { name: 'ID de producto' })).toHaveValue(PRODUCT);
    await user.click(screen.getByRole('button', { name: 'Registrar movimiento' }));
    expect(await screen.findByText('Se registró el movimiento ENT-QA.')).toBeVisible();
    expect(writes).toEqual([
      {
        idempotencyKey: expect.any(String),
        sourceWarehouseId: WAREHOUSE,
        destinationWarehouseId: OTHER_WAREHOUSE,
        notes: '',
        lines: [{ productId: PRODUCT, quantity: '2' }],
      },
    ]);
  });

  it('requires a ten-character adjustment justification and a confirmation before posting', async () => {
    const { user, writes } = open(BASE + '/new-adjustment', [() => result(201, 'Adjustment')]);
    await chooseWarehouse(user, 'Bodega', 'Central');
    await fillLine(user, '5', 'Cantidad contada');
    const justification = screen.getByRole('textbox', { name: 'Justificación' });
    await user.type(justification, ' 123456789 ');
    const submit = screen.getByRole('button', { name: 'Registrar movimiento' });
    await user.click(submit);
    expect(await screen.findByText(/Ingresa al menos 10 caracteres/)).toBeVisible();
    expect(screen.queryByRole('alertdialog')).toBeNull();
    await user.clear(justification);
    await user.type(justification, 'Conteo físico');
    await user.click(submit);
    const dialog = await screen.findByRole('alertdialog', {
      name: 'Confirmar ajuste de existencias',
    });
    expect(writes).toHaveLength(0);
    await user.click(within(dialog).getByRole('button', { name: 'Aplicar ajuste' }));
    expect(await screen.findByText('Se registró el movimiento ENT-QA.')).toBeVisible();
    expect(writes).toEqual([
      {
        idempotencyKey: expect.any(String),
        warehouseId: WAREHOUSE,
        justification: 'Conteo físico',
        lines: [{ productId: PRODUCT, quantity: '5' }],
      },
    ]);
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
