import { useEffect, useRef, useState } from 'react';
import { flexRender, getCoreRowModel, useReactTable } from '@tanstack/react-table';
import type { ColumnDef } from '@tanstack/react-table';
import { ChevronsLeftRight, Inbox } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import { Skeleton } from '@/components/ui/skeleton';

import { QueryError } from './QueryError';

type TableState<T> =
  | { kind: 'loading'; rowCount: number }
  | { kind: 'error'; error: unknown; onRetry: () => void }
  | { kind: 'ready'; rows: T[] };

export type DataColumn<T> = ColumnDef<T> & { id: string; meta?: { isNumeric?: boolean } };

interface DataTableProps<T> {
  caption: string;
  columns: DataColumn<T>[];
  getRowId: (row: T, index: number) => string;
  state: TableState<T>;
  emptyMessage: string;
}

const EMPTY_ROWS: never[] = [];
const CELL_CLASS = 'h-11 px-3 py-2 align-middle';

export function DataTable<T>({
  caption,
  columns,
  getRowId,
  state,
  emptyMessage,
}: DataTableProps<T>) {
  const { t } = useTranslation();
  const container = useRef<HTMLDivElement>(null);
  const [hasOverflow, setHasOverflow] = useState(false);
  const numericIds = new Set(
    columns.filter((column) => column.meta?.isNumeric).map((column) => column.id),
  );
  // TanStack Table v8 exposes mutable callbacks. Keep the instance local to this renderer.
  // eslint-disable-next-line react-hooks/incompatible-library
  const table = useReactTable({
    data: state.kind === 'ready' ? state.rows : EMPTY_ROWS,
    columns,
    getRowId,
    getCoreRowModel: getCoreRowModel(),
    manualPagination: true,
  });
  const rows = table.getRowModel().rows;
  const loading = state.kind === 'loading';

  useEffect(() => {
    const element = container.current;
    if (!element) return;
    const measure = () => setHasOverflow(element.scrollWidth > element.clientWidth);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    const tableElement = element.querySelector('table');
    if (tableElement) observer.observe(tableElement);
    return () => observer.disconnect();
  }, []);

  return (
    <>
      {hasOverflow && (
        <p className="flex items-center gap-2 border-b border-border px-3 py-2 text-xs text-text-muted">
          <ChevronsLeftRight aria-hidden="true" className="size-4" />
          {t('list.scroll')}
        </p>
      )}
      {loading && (
        <p role="status" className="sr-only">
          {t('common.loading')}
        </p>
      )}
      <div
        ref={container}
        role={hasOverflow ? 'region' : undefined}
        tabIndex={hasOverflow ? 0 : undefined}
        aria-label={hasOverflow ? caption : undefined}
        className="relative max-h-[65vh] overflow-auto"
      >
        <table
          className="w-full min-w-max table-fixed border-separate border-spacing-0 text-sm"
          aria-busy={loading}
        >
          <caption className="sr-only">{caption}</caption>
          <colgroup>
            {columns.map((column) => (
              <col key={column.id} style={{ width: column.size }} />
            ))}
          </colgroup>
          <thead className="sticky top-0 z-10 bg-surface-muted text-text-muted">
            {table.getHeaderGroups().map((group) => (
              <tr key={group.id}>
                {group.headers.map((header) => (
                  <th
                    key={header.id}
                    scope="col"
                    className={
                      CELL_CLASS +
                      ' border-b border-border font-medium ' +
                      (numericIds.has(header.column.id) ? 'text-right' : 'text-left')
                    }
                  >
                    {flexRender(header.column.columnDef.header, header.getContext())}
                  </th>
                ))}
              </tr>
            ))}
          </thead>
          <tbody>
            {state.kind === 'loading' &&
              Array.from({ length: state.rowCount }, (_, index) => (
                <tr key={index} aria-hidden="true">
                  {columns.map((column) => (
                    <td key={column.id} className={CELL_CLASS + ' border-b border-border'}>
                      <Skeleton
                        className={'h-3 w-12 ' + (column.meta?.isNumeric ? 'ml-auto' : '')}
                      />
                    </td>
                  ))}
                </tr>
              ))}
            {rows.map((row) => (
              <tr
                key={row.id}
                className="hover:bg-surface-muted motion-safe:animate-in motion-safe:fade-in-0 motion-safe:duration-(--duration-normal)"
              >
                {row.getVisibleCells().map((cell) => (
                  <td
                    key={cell.id}
                    className={
                      CELL_CLASS +
                      ' border-b border-border ' +
                      (numericIds.has(cell.column.id)
                        ? 'text-right tabular-nums whitespace-nowrap'
                        : '')
                    }
                  >
                    {flexRender(cell.column.columnDef.cell, cell.getContext())}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {state.kind === 'error' && <QueryError error={state.error} onRetry={state.onRetry} />}
      {state.kind === 'ready' && rows.length === 0 && (
        <p
          role="status"
          className="grid min-h-32 place-content-center justify-items-center gap-2 p-4 text-center text-sm text-text-muted"
        >
          <Inbox aria-hidden="true" className="size-5" />
          {emptyMessage}
        </p>
      )}
    </>
  );
}
