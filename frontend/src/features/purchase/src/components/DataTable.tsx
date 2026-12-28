import React from 'react';
import { PaginatedTable, type PaginatedTableProps } from './PaginatedTable';

export type DataTableAlign = 'left' | 'center' | 'right';

const alignmentClasses: Record<DataTableAlign, string> = {
  left: 'text-left',
  center: 'text-center',
  right: 'text-right',
};

function classes(...values: Array<string | undefined>) {
  return values.filter(Boolean).join(' ');
}

export function DataTableScrollArea({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={classes(
        'max-h-[calc(100vh-22rem)] min-h-60 overflow-auto overscroll-contain',
        className
      )}
      {...props}
    />
  );
}

export function DataTable({ className, ...props }: PaginatedTableProps) {
  return (
    <PaginatedTable
      className={classes('rfs-purchase-table w-full min-w-max border-separate border-spacing-0 text-xs', className)}
      {...props}
    />
  );
}

export function DataTableHeader({
  className,
  ...props
}: React.HTMLAttributes<HTMLTableSectionElement>) {
  return (
    <thead
      className={classes(
        'sticky top-0 z-20 bg-slate-50 shadow-[0_1px_0_0_rgb(226_232_240)]',
        className
      )}
      {...props}
    />
  );
}

type DataTableHeaderCellProps = Omit<React.ComponentPropsWithoutRef<'th'>, 'align'> & {
  align?: DataTableAlign;
};

export function DataTableHeaderCell({
  align = 'left',
  className,
  ...props
}: DataTableHeaderCellProps) {
  return (
    <th
      className={classes(
        'h-11 whitespace-nowrap px-4 py-3 align-middle text-[10px] font-bold uppercase tracking-wide text-slate-600',
        alignmentClasses[align],
        className
      )}
      {...props}
    />
  );
}

type DataTableCellProps = Omit<React.ComponentPropsWithoutRef<'td'>, 'align'> & {
  align?: DataTableAlign;
};

export function DataTableCell({
  align = 'left',
  className,
  ...props
}: DataTableCellProps) {
  return (
    <td
      className={classes('px-4 py-3 align-middle text-slate-700', alignmentClasses[align], className)}
      {...props}
    />
  );
}
