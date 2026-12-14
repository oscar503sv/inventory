import { createContext, useContext } from 'react';

import type { CurrentUser } from '@/shared/api/schemas';

export interface Credentials {
  email: string;
  password: string;
}

export type Session =
  | { status: 'loading' }
  | { status: 'authenticated'; user: CurrentUser }
  | { status: 'unauthenticated'; reason: 'bootstrap' | 'expired'; error?: unknown }
  | { status: 'unauthenticated'; reason: 'logout'; fromLocationKey: string; error?: unknown };

interface SessionContextValue {
  session: Session;
  login(credentials: Credentials): Promise<void>;
  logout(fromLocationKey: string): Promise<void>;
}

export const SessionContext = createContext<SessionContextValue | null>(null);

export function useSession() {
  const context = useContext(SessionContext);
  if (!context) throw new Error('SessionProvider is missing');
  return context;
}
