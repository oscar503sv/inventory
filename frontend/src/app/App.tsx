import { QueryClientProvider } from '@tanstack/react-query';
import { createBrowserRouter, RouterProvider } from 'react-router-dom';

import './i18n';

import { SessionProvider } from '@/shared/auth/SessionProvider';
import { MotionProvider } from '@/shared/motion/motion-provider';
import { createQueryClient } from '@/shared/query/query-client';
import { ThemeProvider } from '@/shared/theme/theme-provider';

import { appRoutes } from './router';

const queryClient = createQueryClient();
const router = createBrowserRouter(appRoutes);

export function App({
  appRouter = router,
  client = queryClient,
}: {
  appRouter?: typeof router;
  client?: typeof queryClient;
} = {}) {
  return (
    <ThemeProvider>
      <QueryClientProvider client={client}>
        <SessionProvider>
          <MotionProvider>
            <RouterProvider router={appRouter} />
          </MotionProvider>
        </SessionProvider>
      </QueryClientProvider>
    </ThemeProvider>
  );
}
