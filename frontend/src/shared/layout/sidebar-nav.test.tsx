import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';

import { permissionCodes } from '@/shared/auth/permissions';
import { PermissionsProvider } from '@/shared/auth/permissions-provider';

import { SidebarNav } from './sidebar-nav';

function renderSidebar(permissions: readonly string[], collapsed = false) {
  return render(
    <MemoryRouter>
      <PermissionsProvider permissions={permissions}>
        <SidebarNav collapsed={collapsed} />
      </PermissionsProvider>
    </MemoryRouter>,
  );
}

describe('SidebarNav', () => {
  it('renders only the links allowed by the granted permissions', () => {
    renderSidebar([permissionCodes.inventoryRead]);

    expect(screen.getByRole('navigation', { name: 'Navegación principal' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Operación' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Existencias' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Movimientos' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Kardex' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Bodegas' })).toBeInTheDocument();

    expect(screen.queryByRole('link', { name: 'Productos' })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Usuarios' })).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Catálogo' })).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Administración' })).toBeInTheDocument();
  });

  it('shows an empty state without permissions', () => {
    renderSidebar([]);

    expect(
      screen.getByText('No tienes secciones disponibles con tus permisos actuales.'),
    ).toBeInTheDocument();
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
  });

  it('keeps accessible names when the sidebar is collapsed', () => {
    renderSidebar([permissionCodes.auditRead], true);

    expect(screen.getByRole('link', { name: 'Auditoría' })).toBeInTheDocument();
    // Section headings become visually hidden but stay available to assistive technology.
    expect(screen.getByRole('heading', { name: 'Administración' })).toHaveClass('sr-only');
  });
});
