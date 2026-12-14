import type { ReactNode } from 'react';
import { m } from 'motion/react';

export function PageTransition({ children }: { children: ReactNode }) {
  return (
    <m.div initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
      {children}
    </m.div>
  );
}
