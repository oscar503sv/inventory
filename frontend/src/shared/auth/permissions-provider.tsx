import { createContext, useContext } from 'react';
import type { ReactNode } from 'react';

const PermissionsContext = createContext<readonly string[]>([]);

export function PermissionsProvider({
  permissions,
  children,
}: {
  permissions: readonly string[];
  children: ReactNode;
}) {
  return <PermissionsContext.Provider value={permissions}>{children}</PermissionsContext.Provider>;
}

export function usePermissions(): readonly string[] {
  return useContext(PermissionsContext);
}
