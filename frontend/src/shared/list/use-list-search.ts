import { useCallback } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';

import { readPaging } from './paging';
import type { Paging } from './paging';

export function useListSearch(filterKeys: readonly string[]) {
  const [search] = useSearchParams();
  const { hash } = useLocation();
  const navigate = useNavigate();
  const paging = readPaging(search);

  const update = useCallback(
    (values: Record<string, string | undefined>, replace = false) => {
      const next = new URLSearchParams(search);
      for (const [key, value] of Object.entries(values)) {
        if (value) next.set(key, value);
        else next.delete(key);
      }
      if (next.toString() !== search.toString())
        void navigate({ search: next.toString(), hash }, { replace, preventScrollReset: true });
    },
    [search, hash, navigate],
  );

  const replace = useCallback(
    (values: Record<string, string | undefined>) => update(values, true),
    [update],
  );

  return {
    search,
    paging,
    setFilter: (key: string, value?: string) => update({ [key]: value, page: undefined }),
    setPaging: ({ page, pageSize }: Paging) =>
      update({ page: page === 1 ? undefined : String(page), pageSize: String(pageSize) }),
    reset: (defaults: Record<string, string> = {}) =>
      update({
        ...Object.fromEntries(filterKeys.map((key) => [key, undefined])),
        ...defaults,
        page: undefined,
        pageSize: undefined,
      }),
    replace,
  };
}
