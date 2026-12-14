import { useEffect, useState } from 'react';

const FILTER_DELAY_MS = 300;

export function useDebouncedValue(value: string) {
  const [debounced, setDebounced] = useState(value);

  useEffect(() => {
    const timeout = window.setTimeout(() => setDebounced(value), FILTER_DELAY_MS);
    return () => window.clearTimeout(timeout);
  }, [value]);

  return debounced;
}
