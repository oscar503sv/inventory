export const durations = {
  fast: 0.14,
  normal: 0.2,
  slow: 0.3,
} as const;

type Easing = [number, number, number, number];

export const easings: Record<'standard' | 'exit', Easing> = {
  standard: [0.2, 0.8, 0.2, 1],
  exit: [0.4, 0, 1, 1],
};

// Keep these values in sync with --duration-* and --ease-* in src/index.css.
export const transitions = {
  fast: { duration: durations.fast, ease: easings.standard },
  normal: { duration: durations.normal, ease: easings.standard },
  slow: { duration: durations.slow, ease: easings.standard },
} as const;
