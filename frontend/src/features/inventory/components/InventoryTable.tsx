import type { ReactNode } from 'react';
import type { UseQueryResult } from '@tanstack/react-query';

import { DataTable } from '@/shared/list/DataTable';
import type { DataColumn } from '@/shared/list/DataTable';
import { Pagination } from '@/shared/list/Pagination';
import type { Paging } from '@/shared/list/paging';

interface InventoryTableProps<T> {
  title: string;
  columns: DataColumn<T>[];
  getRowId: (row: T) => string;
  query: UseQueryResult<{ items: T[]; totalCount: number }>;
  paging: Paging;
  onPaging: (paging: Paging) => void;
  emptyMessage: string;
  children?: ReactNode;
}

export function InventoryTable<T>({
  title,
  columns,
  getRowId,
  query,
  paging,
  onPaging,
  emptyMessage,
  children,
}: InventoryTableProps<T>) {
  return (
    <div className="min-w-0 rounded-lg border border-border bg-surface">
      {children}
      <DataTable
        caption={title}
        columns={columns}
        getRowId={getRowId}
        state={
          query.isError
            ? { kind: 'error', error: query.error, onRetry: () => void query.refetch() }
            : query.isPending
              ? { kind: 'loading', rowCount: paging.pageSize }
              : { kind: 'ready', rows: query.data.items }
        }
        emptyMessage={emptyMessage}
      />
      <div className="border-t border-border">
        <Pagination {...paging} total={query.data?.totalCount} onChange={onPaging} />
      </div>
    </div>
  );
}
