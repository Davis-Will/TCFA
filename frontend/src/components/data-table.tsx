"use client";

import { Skeleton } from "@/components/ui";

export interface Column<T> {
  key: string;
  header: string;
  render: (row: T) => React.ReactNode;
  hideOnMobile?: boolean;
  align?: "left" | "right";
}

export function DataTable<T>({
  columns,
  rows,
  keyField,
  loading = false,
  empty,
  header,
  footer,
}: {
  columns: Column<T>[];
  rows: T[];
  keyField: (row: T) => string;
  loading?: boolean;
  empty?: React.ReactNode;
  header?: React.ReactNode;
  footer?: React.ReactNode;
}) {
  const actionColumn = columns[columns.length - 1];
  const bodyColumns = columns.slice(1, -1);

  return (
    <div>
      {header && <div className="mb-4">{header}</div>}

      {/* Desktop table */}
      <div className="hidden overflow-x-auto md:block">
        <table className="w-full min-w-[680px] text-left text-sm">
          <thead>
            <tr className="border-b border-zinc-100 text-xs uppercase tracking-wide text-zinc-400 dark:border-slate-700">
              {columns.map((col) => (
                <th
                  key={col.key}
                  className={`px-4 py-2.5 font-medium ${
                    col.align === "right" ? "text-right" : ""
                  }`}
                >
                  {col.header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-100 dark:divide-slate-700">
            {loading
              ? Array.from({ length: 5 }).map((_, i) => (
                  <tr key={i}>
                    {columns.map((col) => (
                      <td key={col.key} className="px-4 py-3">
                        <Skeleton className="h-3.5 w-4/5" />
                      </td>
                    ))}
                  </tr>
                ))
              : rows.map((row) => (
                  <tr
                    key={keyField(row)}
                    className="transition-colors hover:bg-zinc-50 dark:hover:bg-slate-700/40"
                  >
                    {columns.map((col) => (
                      <td
                        key={col.key}
                        className={`px-4 py-3 ${
                          col.align === "right" ? "text-right" : ""
                        }`}
                      >
                        {col.render(row)}
                      </td>
                    ))}
                  </tr>
                ))}
          </tbody>
        </table>
      </div>

      {/* Mobile cards */}
      <div className="space-y-3 md:hidden">
        {loading
          ? Array.from({ length: 4 }).map((_, i) => (
              <div
                key={i}
                className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm dark:border-slate-700 dark:bg-slate-800"
              >
                <Skeleton className="h-4 w-1/2" />
                <Skeleton className="mt-3 h-3 w-full" />
                <Skeleton className="mt-2 h-3 w-2/3" />
              </div>
            ))
          : rows.map((row) => {
              const title = columns[0].render(row);
              return (
                <div
                  key={keyField(row)}
                  className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm dark:border-slate-700 dark:bg-slate-800"
                >
                  <div className="text-sm font-semibold text-zinc-900 dark:text-white">
                    {title}
                  </div>
                  <dl className="mt-3 space-y-2">
                    {bodyColumns
                      .filter((col) => !col.hideOnMobile)
                      .map((col) => (
                        <div
                          key={col.key}
                          className="flex items-center justify-between gap-3 text-xs"
                        >
                          <dt className="shrink-0 text-zinc-500 dark:text-slate-400">
                            {col.header}
                          </dt>
                          <dd className="text-right text-zinc-800 dark:text-slate-200">
                            {col.render(row)}
                          </dd>
                        </div>
                      ))}
                  </dl>
                  {actionColumn && (
                    <div className="mt-4 flex flex-wrap items-center justify-end gap-2">
                      {actionColumn.render(row)}
                    </div>
                  )}
                </div>
              );
            })}
      </div>

      {!loading && rows.length === 0 && empty}
      {footer}
    </div>
  );
}
