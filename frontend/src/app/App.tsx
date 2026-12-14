import { QueryClientProvider } from '@tanstack/react-query';
import { RouterProvider } from 'react-router-dom';

import './i18n';

import { PermissionsProvider } from '@/shared/auth/permissions-provider';
import { MotionProvider } from '@/shared/motion/motion-provider';
import { createQueryClient } from '@/shared/query/query-client';
import { ThemeProvider } from '@/shared/theme/theme-provider';

import { router } from './router';

const queryClient = createQueryClient();

export function App() {
  return (
    <ThemeProvider>
      <QueryClientProvider client={queryClient}>
        {/* Effective permissions will come from GET /api/v1/users/me once sessions land. */}
        <PermissionsProvider permissions={[]}>
          <MotionProvider>
            <RouterProvider router={router} />
          </MotionProvider>
        </PermissionsProvider>
      </QueryClientProvider>
    </ThemeProvider>
  );
}
