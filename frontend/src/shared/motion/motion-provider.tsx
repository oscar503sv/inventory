import { domAnimation, LazyMotion, MotionConfig } from 'motion/react';
import type { ReactNode } from 'react';

import { durations, easings } from './motion-tokens';

// `m` components plus LazyMotion keep only the DOM feature set in the bundle.
export function MotionProvider({ children }: { children: ReactNode }) {
  return (
    <LazyMotion features={domAnimation} strict>
      <MotionConfig
        reducedMotion="user"
        transition={{ duration: durations.normal, ease: easings.standard }}
      >
        {children}
      </MotionConfig>
    </LazyMotion>
  );
}
