import type { ReactNode } from 'react';
import { act, render, renderHook, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { App } from '@/app/App';
import { appRoutes } from '@/app/router';
import { accessTokenStore } from '@/shared/api/client';
import { permissionCodes } from '@/shared/auth/permissions';
import { createQueryClient } from '@/shared/query/query-client';
import { productKeys } from '@/shared/query/product-keys';

import { useProductFilters } from '../hooks/use-product-filters';
import { catalogFormSchema, productEditSchema, productFormSchema } from '../types/catalog-forms';
import '@/features/catalog/pages/ProductsPage';
import '@/features/catalog/pages/CategoriesPage';
import '@/features/catalog/pages/ProductFormPage';

const PRODUCT = {
  id: 'a93e8e93-5001-44b6-80f0-31a8990f2724',
  sku: 'DRILL-01',
  code: 'D001',
  name: 'Taladro',
  description: '',
  categoryId: 'ca731534-e4a7-48eb-b766-4df1bb021699',
  brandId: 'ccb87ee8-e19f-4018-9bc8-6d9317415805',
  unitOfMeasureId: '971bd938-7970-40d6-8c8d-e1be4734f238',
  minimumStock: 1.25,
  isActive: true,
  version: 4_294_967_295,
};
const BASE = '/catalog/products';
const PRODUCT_API = '/api/v1/products';
const CATEGORY_API = '/api/v1/categories';
const ADMIN = [
  permissionCodes.productsRead,
  permissionCodes.productsCreate,
  permissionCodes.productsUpdate,
  permissionCodes.productsDelete,
];
const USER_ID = '8dd8a55d-8d5e-4efe-9b37-65cd5c4cb99f';

function open(
  path = BASE,
  options: {
    permissions?: string[];
    productReplies?: Response[];
    categoryReplies?: Response[];
    deactivateReplies?: Response[];
    listStatus?: number;
  } = {},
) {
  const reads: URL[] = [];
  const writes: { path: string; method: string; body?: unknown }[] = [];
  const product = { ...PRODUCT };
  const categories = [{ id: PRODUCT.categoryId, name: 'Herramientas', description: '' }];

  vi.stubGlobal(
    'fetch',
    vi.fn<typeof fetch>(async (input, init) => {
      const url = new URL(String(input), location.origin);
      const method = init?.method ?? 'GET';
      const body: unknown = init?.body ? JSON.parse(String(init.body)) : undefined;
      const { pathname, searchParams } = url;
      if (pathname === '/api/v1/auth/refresh') {
        return Response.json({ accessToken: 'testing', userId: USER_ID });
      }
      if (method === 'GET') reads.push(url);
      else writes.push({ path: pathname, method, body });
      switch (pathname) {
        case '/api/v1/warehouses':
          return Response.json([]);
        case '/api/v1/users/me':
          return Response.json({
            id: USER_ID,
            email: 'tester@example.test',
            userName: 'tester',
            fullName: 'Test',
            permissions: options.permissions ?? ADMIN,
            warehouseIds: [],
            hasAllWarehousesAccess: false,
          });
        case CATEGORY_API: {
          if (method === 'GET') return Response.json(categories);
          const planned = options.categoryReplies?.shift();
          if (planned) return planned;
          const category = { id: USER_ID, name: 'Equipo', description: 'Nuevas herramientas' };
          categories.push(category);
          return Response.json(category);
        }
        case '/api/v1/brands':
          return Response.json([{ id: PRODUCT.brandId, name: 'Marca A', description: '' }]);
        case '/api/v1/units-of-measure':
          return Response.json([{ id: PRODUCT.unitOfMeasureId, name: 'Pieza', code: 'PZ' }]);
        case PRODUCT_API + '/' + PRODUCT.id:
          if (method === 'DELETE') {
            const planned = options.deactivateReplies?.shift();
            if (planned) return planned;
            product.isActive = false;
            return new Response(null, { status: 204 });
          }
          return method === 'GET'
            ? Response.json(product)
            : (options.productReplies?.shift() ?? Response.json(product));
        case PRODUCT_API: {
          if (method === 'POST')
            return options.productReplies?.shift() ?? Response.json(product, { status: 201 });
          if (options.listStatus) return new Response(null, { status: options.listStatus });
          const hasMatch = !searchParams.get('search') || searchParams.get('search') === 'Taladro';
          return Response.json({
            items: hasMatch ? [product] : [],
            page: Number(searchParams.get('page') ?? 1),
            pageSize: Number(searchParams.get('pageSize') ?? 20),
            totalCount: hasMatch ? 38 : 0,
            totalPages: hasMatch ? 2 : 0,
          });
        }
        default:
          return new Response(null, { status: 404 });
      }
    }),
  );

  const user = userEvent.setup({ delay: null });
  const client = createQueryClient();
  const router = createMemoryRouter(appRoutes, { initialEntries: [path] });
  render(<App appRouter={router} client={client} />);
  return { user, client, router, reads, writes, product };
}

async function choose(user: ReturnType<typeof userEvent.setup>, label: string, option: string) {
  await user.click(screen.getByRole('button', { name: label + ' Seleccionar' }));
  await user.click(
    within(screen.getByRole('listbox', { name: label })).getByRole('option', { name: option }),
  );
}

async function fillProduct(user: ReturnType<typeof userEvent.setup>) {
  await user.type(screen.getByRole('textbox', { name: 'SKU' }), ' NEW-01 ');
  await user.type(screen.getByRole('textbox', { name: 'Nombre' }), ' Taladro nuevo ');
  await user.clear(screen.getByRole('textbox', { name: 'Stock mínimo' }));
  await user.type(screen.getByRole('textbox', { name: 'Stock mínimo' }), '2,375');
  await choose(user, 'Categoría', 'Herramientas');
  await choose(user, 'Marca', 'Marca A');
  await choose(user, 'Unidad de medida', 'Pieza (PZ)');
}

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  accessTokenStore.clear();
  localStorage.clear();
});

describe('product catalog', () => {
  it('reads the search, page and status from the URL and sends them to the API', async () => {
    const { user, reads, router } = open(BASE + '?page=2&isActive=true&search=Taladro');
    expect(await screen.findByRole('cell', { name: 'Herramientas' })).toBeVisible();
    expect(screen.getByRole('combobox', { name: 'Estado' })).toHaveValue('true');
    expect(screen.getByRole('searchbox', { name: /buscar por/i })).toHaveValue('Taladro');
    expect(screen.getByText('Página 2 de 2 · 38 resultados')).toBeVisible();
    const request = reads.find(({ pathname }) => pathname === PRODUCT_API);
    expect(Object.fromEntries(request?.searchParams ?? [])).toEqual({
      page: '2',
      pageSize: '20',
      search: 'Taladro',
      isActive: 'true',
    });

    await user.click(screen.getByRole('button', { name: 'Página anterior' }));
    expect(router.state.location.search).toBe('?isActive=true&search=Taladro&pageSize=20');
    await user.click(screen.getByRole('button', { name: 'Restablecer filtros' }));
    expect(router.state.location.search).toBe('');
    expect(screen.getByRole('searchbox', { name: /buscar por/i })).toHaveValue('');
  });

  it('commits only the final search draft to the URL after 300 ms and resets the page', () => {
    vi.useFakeTimers();
    const { result } = renderHook(useProductFilters, {
      wrapper: ({ children }: { children: ReactNode }) => (
        <MemoryRouter initialEntries={[BASE + '?page=2&isActive=true']}>{children}</MemoryRouter>
      ),
    });

    act(() => result.current.setDraft('Tala'));
    act(() => vi.advanceTimersByTime(200));
    act(() => result.current.setDraft('Taladro'));
    act(() => vi.advanceTimersByTime(299));

    expect(result.current.search.toString()).toBe('page=2&isActive=true');
    expect(result.current.draft).toBe('Taladro');

    act(() => vi.advanceTimersByTime(1));
    expect(result.current.search.toString()).toBe('isActive=true&search=Taladro');
    expect(result.current.paging.page).toBe(1);
  });

  it('focuses required fields, sends a clean create payload and invalidates product lookups', async () => {
    const { user, client, router, writes } = open(BASE + '/new?isActive=true');
    const invalidate = vi.spyOn(client, 'invalidateQueries');
    await user.click(await screen.findByRole('button', { name: 'Guardar' }));
    expect(await screen.findAllByText('Completa este campo.')).toHaveLength(5);
    await waitFor(() => expect(screen.getByRole('textbox', { name: 'SKU' })).toHaveFocus());
    expect(writes).toHaveLength(0);

    await fillProduct(user);
    await user.click(screen.getByRole('button', { name: 'Guardar' }));
    expect(await screen.findByText('Producto creado.')).toBeVisible();
    expect(router.state.location.search).toBe('?isActive=true');
    expect(writes).toEqual([
      {
        path: PRODUCT_API,
        method: 'POST',
        body: {
          sku: 'NEW-01',
          code: '',
          name: 'Taladro nuevo',
          description: '',
          minimumStock: 2.375,
          categoryId: PRODUCT.categoryId,
          brandId: PRODUCT.brandId,
          unitOfMeasureId: PRODUCT.unitOfMeasureId,
        },
      },
    ]);
    for (const queryKey of [
      productKeys.lists,
      productKeys.search,
      productKeys.lookup,
      productKeys.detail,
    ])
      expect(invalidate).toHaveBeenCalledWith({ queryKey });
  });

  it.each(['sku', 'code'])('maps a duplicate %s to its field in English', async (field) => {
    const { user } = open(BASE + '/new', {
      productReplies: [
        Response.json(
          { code: 'conflict.duplicate', details: { field }, detail: 'Private backend message' },
          { status: 409 },
        ),
      ],
    });
    await screen.findByRole('button', { name: 'Guardar' });
    await fillProduct(user);
    await user.selectOptions(screen.getByRole('combobox', { name: 'Idioma' }), 'en');
    expect(await screen.findByRole('heading', { name: 'New product' })).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'A record with this value already exists.',
    );
    const duplicate = screen.getByRole('textbox', { name: field === 'sku' ? 'SKU' : 'Code' });
    await waitFor(() => expect(duplicate).toHaveFocus());
    expect(duplicate).toHaveAccessibleDescription('A record with this value already exists.');
    expect(screen.queryByText('Private backend message')).toBeNull();
  });

  it('edits mutable fields and maps a 422 field error before retrying', async () => {
    const { user, writes } = open(BASE + '/' + PRODUCT.id + '/edit', {
      productReplies: [
        Response.json({ errors: { '$.MinimumStock': ['Invalid'] } }, { status: 422 }),
      ],
    });
    const name = await screen.findByRole('textbox', { name: 'Nombre' });
    expect(name).toHaveValue('Taladro');
    expect(screen.queryByRole('textbox', { name: 'SKU' })).toBeNull();
    await user.clear(name);
    await user.type(name, 'Taladro editado');
    await user.click(screen.getByRole('button', { name: 'Guardar' }));
    expect(
      await screen.findByText('El servidor rechazó este valor. Revísalo e inténtalo de nuevo.'),
    ).toBeVisible();
    const minimum = screen.getByRole('textbox', { name: 'Stock mínimo' });
    await waitFor(() => expect(minimum).toHaveFocus());
    await user.clear(minimum);
    await user.type(minimum, '5.5');
    await user.click(screen.getByRole('button', { name: 'Guardar' }));
    expect(await screen.findByText('Producto actualizado.')).toBeVisible();
    expect(writes[1]).toEqual({
      path: PRODUCT_API + '/' + PRODUCT.id,
      method: 'PUT',
      body: {
        name: 'Taladro editado',
        description: '',
        minimumStock: 5.5,
        version: PRODUCT.version,
        categoryId: PRODUCT.categoryId,
        brandId: PRODUCT.brandId,
        unitOfMeasureId: PRODUCT.unitOfMeasureId,
      },
    });
  });

  it('retains the edit and its original version until latest is explicitly reloaded', async () => {
    const { user, product, writes, reads, client } = open(BASE + '/' + PRODUCT.id + '/edit', {
      productReplies: [
        Response.json({ code: 'concurrency.conflict', detail: 'private' }, { status: 409 }),
      ],
    });
    const name = await screen.findByRole('textbox', { name: 'Nombre' });
    await user.clear(name);
    await user.type(name, 'Borrador');
    Object.assign(product, { name: 'Cambio externo', version: 0 });
    await act(() => client.invalidateQueries({ queryKey: [...productKeys.editor, PRODUCT.id] }));
    expect(name).toHaveValue('Borrador');
    await user.click(screen.getByRole('button', { name: 'Guardar' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Otra persona cambió este registro.',
    );
    expect(name).toHaveValue('Borrador');
    expect(writes[0]?.body).toMatchObject({ version: PRODUCT.version });
    expect(screen.getByRole('button', { name: 'Guardar' })).toBeDisabled();
    const reload = screen.getByRole('button', { name: 'Recargar última versión' });
    expect(reload).toHaveAccessibleDescription(
      'Al recargar, se reemplazarán los cambios sin guardar.',
    );
    const readCount = reads.length;
    await user.click(reload);
    await waitFor(() => expect(name).toHaveValue('Cambio externo'));
    expect(reads.slice(readCount).map(({ pathname }) => pathname)).toContain(
      PRODUCT_API + '/' + PRODUCT.id,
    );
    await user.click(screen.getByRole('button', { name: 'Guardar' }));
    expect(await screen.findByText('Producto actualizado.')).toBeVisible();
    expect(writes[1]?.body).toMatchObject({ version: 0 });
  });

  it('requires confirmation and refreshes the active badge after deactivation', async () => {
    const { user, writes } = open();
    await user.click(await screen.findByRole('button', { name: 'Desactivar Taladro' }));
    const dialog = await screen.findByRole('alertdialog');
    await user.click(within(dialog).getByRole('button', { name: 'Cancelar' }));
    expect(writes).toHaveLength(0);
    await user.click(screen.getByRole('button', { name: 'Desactivar Taladro' }));
    await user.click(
      within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Desactivar' }),
    );
    expect(await screen.findByText('Producto desactivado.')).toBeVisible();
    expect(screen.getByRole('cell', { name: 'Inactivo' })).toBeVisible();
    expect(writes).toEqual([
      { path: PRODUCT_API + '/' + PRODUCT.id, method: 'DELETE', body: undefined },
    ]);
  });

  it('shows a localized 404 when editing a missing product', async () => {
    const missingId = 'cb936036-a831-4482-9c69-6b01dc8cbff4';
    const { reads, writes } = open(BASE + '/' + missingId + '/edit?page=2');
    expect(await screen.findByRole('alert')).toHaveTextContent('El recurso solicitado no existe.');
    expect(reads.some(({ pathname }) => pathname === PRODUCT_API + '/' + missingId)).toBe(true);
    expect(screen.queryByRole('button', { name: 'Guardar' })).toBeNull();
    expect(screen.getByRole('link', { name: 'Volver a productos' })).toHaveAttribute(
      'href',
      BASE + '?page=2',
    );
    expect(writes).toHaveLength(0);
  });

  it('announces a failed deactivation and allows retrying from the same dialog', async () => {
    const { user, writes } = open(BASE, {
      deactivateReplies: [new Response(null, { status: 500 })],
    });
    await user.click(await screen.findByRole('button', { name: 'Desactivar Taladro' }));
    const dialog = within(await screen.findByRole('alertdialog'));
    const confirm = dialog.getByRole('button', { name: 'Desactivar' });
    await user.click(confirm);
    expect(await dialog.findByRole('alert')).toHaveTextContent(
      'El servidor no pudo completar la operación.',
    );
    expect(confirm).toBeEnabled();
    expect(writes).toHaveLength(1);

    await user.click(confirm);
    expect(await screen.findByText('Producto desactivado.')).toBeVisible();
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(screen.getByRole('cell', { name: 'Inactivo' })).toBeVisible();
    expect(writes.map(({ method }) => method)).toEqual(['DELETE', 'DELETE']);
  });

  it('hides write actions, guards direct URLs', async () => {
    const { router } = open(BASE, { permissions: [permissionCodes.productsRead] });
    await screen.findByRole('cell', { name: /Taladro/ });
    expect(screen.queryByRole('link', { name: 'Nuevo producto' })).toBeNull();
    expect(screen.queryByRole('link', { name: 'Editar Taladro' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Desactivar Taladro' })).toBeNull();
    await act(() => router.navigate(BASE + '/new'));
    expect(await screen.findByRole('heading', { name: '403 · Acceso denegado' })).toBeVisible();
    await act(() => router.navigate(BASE + '/' + PRODUCT.id + '/edit'));
    await waitFor(() => expect(router.state.location.pathname).toContain('/edit'));
    expect(screen.getByRole('heading', { name: '403 · Acceso denegado' })).toBeVisible();
  });

  it('shows a localized API 403 without a retry action', async () => {
    open(BASE, { listStatus: 403 });
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'No tienes permisos para realizar esta acción.',
    );
    expect(screen.queryByRole('button', { name: 'Reintentar' })).toBeNull();
  });

  it('creates a category, maps duplicate names, refreshes the list and restores focus', async () => {
    const { user, client, writes } = open('/catalog/categories', {
      categoryReplies: [
        Response.json({ code: 'conflict.duplicate', details: { field: 'name' } }, { status: 409 }),
      ],
    });
    const invalidate = vi.spyOn(client, 'invalidateQueries');
    const trigger = await screen.findByRole('button', { name: 'Nueva categoría' });
    await user.click(trigger);
    const name = screen.getByRole('textbox', { name: 'Nombre' });
    await user.type(name, 'Herramientas');
    await user.click(screen.getByRole('button', { name: 'Guardar' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Ya existe un registro con este valor.',
    );
    await waitFor(() => expect(name).toHaveFocus());
    await user.clear(name);
    await user.type(name, 'Equipo');
    await user.type(screen.getByRole('textbox', { name: 'Descripción' }), 'Nuevas herramientas');
    await user.click(screen.getByRole('button', { name: 'Guardar' }));
    expect(await screen.findByRole('cell', { name: 'Equipo' })).toBeVisible();
    expect(screen.getByText('Categoría creada.')).toBeVisible();
    expect(trigger).toHaveFocus();
    expect(writes[1]).toEqual({
      path: CATEGORY_API,
      method: 'POST',
      body: { name: 'Equipo', description: 'Nuevas herramientas' },
    });
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['catalog', 'references', 'categories'] });
  });
});

describe('catalog form length limits', () => {
  it.each([
    { label: 'new product SKU', key: 'sku', limit: 64, schema: productFormSchema },
    { label: 'new product name', key: 'name', limit: 256, schema: productFormSchema },
    { label: 'edited product name', key: 'name', limit: 256, schema: productEditSchema },
    { label: 'category name', key: 'name', limit: 128, schema: catalogFormSchema('categories') },
  ] as const)('checks the raw length of $label before trimming', ({ key, limit, schema }) => {
    const values = { ...PRODUCT, minimumStock: String(PRODUCT.minimumStock) };
    const atLimit = 'A'.repeat(limit);

    expect(schema.parse({ ...values, [key]: atLimit })).toHaveProperty(key, atLimit);
    expect(schema.parse({ ...values, [key]: ' ' + atLimit.slice(1) })).toHaveProperty(
      key,
      atLimit.slice(1),
    );
    for (const extra of ['A', ' ']) {
      const result = schema.safeParse({ ...values, [key]: atLimit + extra });
      expect(result.error?.issues).toEqual([
        expect.objectContaining({ path: [key], message: 'tooLong' }),
      ]);
    }
  });
});
