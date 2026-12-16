import { useDraftFilter } from '@/shared/list/use-draft-filter';

const FILTER_KEYS = ['search', 'isActive'] as const;

export function useProductFilters() {
  const list = useDraftFilter({
    filterKey: 'search',
    filterKeys: FILTER_KEYS,
    history: 'replace',
    preserveDraftText: true,
  });
  const rawStatus = list.search.get('isActive');
  const status = rawStatus === 'true' || rawStatus === 'false' ? rawStatus : '';
  return {
    ...list,
    term: list.value,
    status,
    draft: list.input,
    setDraft: list.setInput,
    reset: () => {
      list.setInput('');
      list.reset();
    },
  };
}
