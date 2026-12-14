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
