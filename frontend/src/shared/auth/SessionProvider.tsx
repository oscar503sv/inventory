import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';

import {
  accessTokenStore,
  apiRequest,
  apiRequestEmpty,
  AUTH_LOGIN_PATH,
  AUTH_LOGOUT_PATH,
  onSessionExpired,
  refreshAccessToken,
} from '@/shared/api/client';
import { accessTokenResponseSchema, currentUserSchema } from '@/shared/api/schemas';
import type { CurrentUser } from '@/shared/api/schemas';

import { PermissionsProvider } from './permissions-provider';
import { SessionContext } from './session-context';
import type { Credentials, Session } from './session-context';

function loadCurrentUser() {
  return apiRequest('/api/v1/users/me', currentUserSchema);
}

export function SessionProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [session, setSession] = useState<Session>({ status: 'loading' });
  const bootstrap = useRef<Promise<CurrentUser> | null>(null);
  const isSigningOut = useRef(false);

  useEffect(() => {
    let active = true;
    const unsubscribe = onSessionExpired((error) => {
      if (isSigningOut.current) return;
      queryClient.clear();
      setSession((current) =>
        current.status === 'authenticated'
          ? { status: 'unauthenticated', reason: 'expired', error }
          : current,
      );
    });

    // Reuse the same restoration during React's development effect replay.
    bootstrap.current ??= refreshAccessToken().then(loadCurrentUser);
    void bootstrap.current.then(
      (user) => {
        if (active) setSession({ status: 'authenticated', user });
      },
      () => {
        if (!active) return;
        accessTokenStore.clear();
        setSession({ status: 'unauthenticated', reason: 'bootstrap' });
      },
    );

    return () => {
      active = false;
      unsubscribe();
    };
  }, [queryClient]);

  async function login(credentials: Credentials) {
    const { accessToken, userId } = await apiRequest(AUTH_LOGIN_PATH, accessTokenResponseSchema, {
      method: 'POST',
      body: credentials,
    });

    accessTokenStore.set(accessToken, userId);
    try {
      const user = await loadCurrentUser();
      setSession({ status: 'authenticated', user });
    } catch (error) {
      accessTokenStore.clear();
      throw error;
    }
  }

  async function logout(fromLocationKey: string) {
    if (isSigningOut.current) return;
    isSigningOut.current = true;
    try {
      await apiRequestEmpty(AUTH_LOGOUT_PATH, { method: 'POST' });
      setSession({ status: 'unauthenticated', reason: 'logout', fromLocationKey });
    } catch (error) {
      setSession({ status: 'unauthenticated', reason: 'logout', fromLocationKey, error });
    } finally {
      accessTokenStore.clear();
      queryClient.clear();
      isSigningOut.current = false;
    }
  }

  return (
    <SessionContext.Provider value={{ session, login, logout }}>
      <PermissionsProvider
        permissions={session.status === 'authenticated' ? session.user.permissions : []}
      >
        {children}
      </PermissionsProvider>
    </SessionContext.Provider>
  );
}
