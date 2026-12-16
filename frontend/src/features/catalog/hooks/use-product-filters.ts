import { useEffect, useState } from 'react';

import { useDebouncedValue } from '@/shared/list/use-debounced-value';
import { useListSearch } from '@/shared/list/use-list-search';

const FILTERS = ['search', 'isActive'] as const;

export function useProductFilters() {
  const list = useListSearch(FILTERS);
  const { search, replace } = list;
  const term = search.get('search')?.trim() ?? '';
  const rawStatus = search.get('isActive');
  const status = rawStatus === 'true' || rawStatus === 'false' ? rawStatus : '';
  const [draft, setDraft] = useState({ term, text: term });

  // Back/forward and reset replace the input without leaving a pending URL update behind.
  if (draft.term !== term) {
    setDraft({ term, text: draft.text.trim() === term ? draft.text : term });
  }
  const trimmed = draft.text.trim();
  const debounced = useDebouncedValue(trimmed);
  useEffect(() => {
    if (debounced === trimmed && debounced !== term)
      replace({ search: debounced || undefined, page: undefined });
  }, [debounced, trimmed, term, replace]);

  return {
    ...list,
    term,
    status,
    draft: draft.text,
    setDraft: (text: string) => setDraft({ term, text }),
    reset: () => {
      setDraft({ term, text: '' });
      list.reset();
    },
  };
}
