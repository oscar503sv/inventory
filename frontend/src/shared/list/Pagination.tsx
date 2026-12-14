import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import { Button } from '@/components/ui/button';

import { MAX_PAGE, PAGE_SIZES } from './paging';
import type { Paging } from './paging';

interface PaginationProps extends Paging {
  total: number | undefined;
  onChange: (paging: Paging) => void;
}

export function Pagination({ page, pageSize, total, onChange }: PaginationProps) {
  const { t, i18n } = useTranslation();
  const format = new Intl.NumberFormat(i18n.resolvedLanguage).format;
  const totalPages = total === undefined ? undefined : Math.max(1, Math.ceil(total / pageSize));
  const lastPage = totalPages === undefined ? undefined : Math.min(totalPages, MAX_PAGE);
  const canGoNext = lastPage !== undefined && page < lastPage;
  return (
    <nav
      aria-label={t('list.pagination')}
      className="flex flex-wrap items-center justify-between gap-3 px-3 py-2.5"
    >
      <span role="status" className="text-sm text-text-muted tabular-nums">
        {total === undefined
          ? t('list.pagePending', { page: format(page) })
          : lastPage !== undefined && page > lastPage
            ? t('list.pageUnavailable', { page: format(page), pages: format(lastPage) })
            : t('list.pageSummary', {
                page: format(page),
                pages: format(lastPage ?? 1),
                total: format(total),
              })}
        {totalPages !== undefined && totalPages > MAX_PAGE && (
          <span className="ml-2">{t('list.pageLimit')}</span>
        )}
      </span>
      <div className="flex flex-wrap items-center gap-2">
        {lastPage !== undefined && page > lastPage && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => onChange({ page: lastPage, pageSize })}
          >
            {t('list.lastPage')}
          </Button>
        )}
        <label className="flex items-center gap-2 text-sm text-text-muted">
          {t('list.pageSize')}
          <select
            value={pageSize}
            className="h-8 rounded-md border border-input bg-surface px-2 text-text"
            onChange={(event) => {
              const size = PAGE_SIZES.find((value) => String(value) === event.target.value);
              if (size !== undefined) onChange({ page: 1, pageSize: size });
            }}
          >
            {PAGE_SIZES.map((size) => (
              <option key={size} value={size}>
                {format(size)}
              </option>
            ))}
          </select>
        </label>
        <Button
          variant="outline"
          size="icon-sm"
          aria-label={t('list.previous')}
          disabled={page <= 1}
          onClick={() => onChange({ page: page - 1, pageSize })}
        >
          <ChevronLeft aria-hidden="true" />
        </Button>
        <Button
          variant="outline"
          size="icon-sm"
          aria-label={t('list.next')}
          aria-disabled={!canGoNext}
          className="aria-disabled:opacity-50"
          onClick={() => {
            if (canGoNext) onChange({ page: page + 1, pageSize });
          }}
        >
          <ChevronRight aria-hidden="true" />
        </Button>
      </div>
    </nav>
  );
}
