import { useEffect, useRef, useState } from 'react';

import { useDebouncedValue } from './use-debounced-value';
import { useListSearch } from './use-list-search';

interface UseDraftFilterOptions {
  filterKey: string;
  filterKeys: readonly string[];
  history?: 'push' | 'replace';
  preserveDraftText?: boolean;
}

export function useDraftFilter({
  filterKey,
  filterKeys,
  history = 'push',
  preserveDraftText = false,
}: UseDraftFilterOptions) {
  const list = useListSearch(filterKeys);
  const value = list.search.get(filterKey)?.trim() ?? '';
  const [draft, setDraft] = useState({ value, text: value });

  // External navigation (back/forward, reset) replaces the input unless it already
  // matches the committed term and the feature keeps the user's typed spacing.
  if (draft.value !== value) {
    setDraft({
      value,
      text: preserveDraftText && draft.text.trim() === value ? draft.text : value,
    });
  }

  const trimmed = draft.text.trim();
  const debounced = useDebouncedValue(trimmed);
  const setFilterRef = useRef(list.setFilter);
  const replaceRef = useRef(list.replace);
  useEffect(() => {
    setFilterRef.current = list.setFilter;
    replaceRef.current = list.replace;
  });

  useEffect(() => {
    if (debounced !== trimmed || debounced === value) return;
    const next = debounced || undefined;
    if (history === 'replace') replaceRef.current({ [filterKey]: next, page: undefined });
    else setFilterRef.current(filterKey, next);
  }, [debounced, filterKey, history, trimmed, value]);

  return {
    ...list,
    value,
    input: draft.text,
    setInput: (text: string) => setDraft({ value, text }),
    debouncedValue: debounced,
  };
}
