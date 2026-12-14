export const MAX_PAGE = 1000;
export const PAGE_SIZES = [10, 20, 50, 100] as const;
export type PageSize = (typeof PAGE_SIZES)[number];

export interface Paging {
  page: number;
  pageSize: PageSize;
}

export function readPaging(search: URLSearchParams): Paging {
  const page = Number(search.get('page'));
  const pageSize = PAGE_SIZES.find((size) => String(size) === search.get('pageSize'));
  return {
    page: Number.isSafeInteger(page) ? Math.max(1, Math.min(page, MAX_PAGE)) : 1,
    pageSize: pageSize ?? 20,
  };
}
