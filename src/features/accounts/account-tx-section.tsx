import { getServerLocale } from '@/lib/i18n/server-locale';
// AccountTxSection: bảng giao dịch cho account detail.
// - Group theo ngày (occurred_at)
// - Mỗi row: icon category (hoặc transfer), tên category, note (nếu có), số tiền
// - Không có action Sửa/Xoá ở đây — user navigate sang /transactions để sửa.
//   Lý do: tránh 2 nơi cùng sửa 1 transaction, giữ single source of truth.
// - Load more: Link với ?before=YYYY-MM-DD của row cuối (cursor pagination,
//   tận dụng listTransactions có sẵn).
import Link from 'next/link';
import {
  ArrowDownLeft,
  ArrowUpRight,
  ArrowLeftRight,
  Receipt,
  ChevronDown,
} from 'lucide-react';

import {
  Table,
  TableBody,
  TableCell,
  TableRow,
} from '@/components/ui/table';
import { Button } from '@/components/ui/button';
import { getIcon } from '@/features/categories/icon-catalog';
import { formatCurrency, getNumberLocale } from '@/lib/format';
import { isReportableTransaction } from '@/features/transactions/operations';
import * as m from '@/paraglide/messages';

type Row = {
  id: string;
  occurred_at: string;
  type: 'income' | 'expense' | 'transfer';
  operation_role: 'movement' | 'fee' | null;
  operation_kind: 'transfer' | 'withdrawal' | null;
  amount: number;
  note: string | null;
  category: { id: string; name: string; icon_name: string; color: string; type: 'income' | 'expense' } | null;
  account: { id: string; name: string };
};

interface AccountTxSectionProps {
  transactions: Row[];
  currencyCode: string;
  nextBefore: string | undefined;
  hasMore: boolean;
}

export async function AccountTxSection({
  transactions,
  currencyCode,
  nextBefore,
  hasMore,
}: AccountTxSectionProps) {
  const locale = await getServerLocale();
  // Group by occurred_at (YYYY-MM-DD), giữ thứ tự desc theo ngày.
  const groups = (() => {
    const map = new Map<string, Row[]>();
    for (const t of transactions) {
      const key = t.occurred_at.slice(0, 10);
      const arr = map.get(key);
      if (arr) arr.push(t);
      else map.set(key, [t]);
    }
    return Array.from(map.entries()).sort(([a], [b]) => (a < b ? 1 : -1));
  })();

  const dateFmt = new Intl.DateTimeFormat(getNumberLocale(locale), {
    weekday: 'short',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });

  if (transactions.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-border bg-muted/40 p-8 text-center">
        <div className="mx-auto mb-3 inline-flex size-12 items-center justify-center rounded-lg border border-border bg-secondary">
          <Receipt className="size-6 text-muted-foreground" />
        </div>
        <p className="text-sm text-muted-foreground">{m.account_detail_no_transactions({}, { locale })}</p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {groups.map(([day, rows]) => (
        <div key={day} className="overflow-hidden rounded-xl border border-border bg-card [&_[data-slot=table-container]]:rounded-none [&_[data-slot=table-container]]:border-0">
          <div className="flex items-center justify-between border-b border-border bg-secondary px-4 py-2">
            <span className="font-heading text-xs font-semibold">
              {dateFmt.format(new Date(day))}
            </span>
            <span className="font-mono text-xs text-muted-foreground">{rows.length}</span>
          </div>
          <Table className="table-fixed">
            <TableBody>
              {rows.map((t) => {
                const internal = !isReportableTransaction(t);
                const CatIcon = !internal && t.category ? getIcon(t.category.icon_name) : null;
                const color =
                  internal ? 'var(--primary-foreground)' : t.type === 'income'
                    ? 'var(--income)'
                    : t.type === 'expense'
                      ? 'var(--expense)'
                      : 'var(--primary-foreground)';
                const rowLabel = internal
                  ? t.operation_kind === 'withdrawal' ? m.transactions_operation_withdrawal({}, { locale }) : m.transactions_type_transfer({}, { locale })
                  : t.category?.name ?? (t.type === 'expense' ? m.transactions_type_expense({}, { locale }) : m.transactions_type_income({}, { locale }));
                return (
                  <TableRow key={t.id}>
                    <TableCell className="w-12">
                      <div
                        className="flex size-9 items-center justify-center rounded-lg border border-border text-white"
                        style={{ backgroundColor: !internal && t.category?.color || color }}
                      >
                        {internal ? <ArrowLeftRight className="size-4" /> : CatIcon ? (
                          <CatIcon className="size-4" />
                        ) : t.type === 'income' ? (
                          <ArrowDownLeft className="size-4" />
                        ) : t.type === 'expense' ? (
                          <ArrowUpRight className="size-4" />
                        ) : (
                          <ArrowLeftRight className="size-4" />
                        )}
                      </div>
                    </TableCell>
                    <TableCell className="min-w-0 whitespace-normal [overflow-wrap:anywhere]">
                      <div className="font-heading text-sm font-bold">
                        {rowLabel}
                      </div>
                      {t.note ? (
                        <div className="mt-0.5 truncate text-xs text-muted-foreground">{t.note}</div>
                      ) : null}
                    </TableCell>
                    <TableCell className="w-[40%] whitespace-normal text-right [overflow-wrap:anywhere] font-heading text-base font-bold">
                      <span
                        className={
                          t.type === 'income'
                            ? 'text-income'
                            : t.type === 'expense'
                              ? 'text-expense'
                              : 'text-foreground'
                        }
                      >
                        {t.type === 'income' ? '+' : t.type === 'expense' ? '−' : '⇄'}
                        {' '}
                        {formatCurrency(t.amount, currencyCode, locale)}
                      </span>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
      ))}

      {hasMore && nextBefore ? (
        <div className="flex justify-center pt-2">
          <Button
            nativeButton={false}
            render={
              <Link
                href={`?before=${nextBefore}`}
                aria-label={m.account_detail_load_more_aria({}, { locale })}
                className="inline-flex items-center gap-1.5"
                scroll={false}
              />
            }
          >
            <ChevronDown className="size-4" />
            {m.account_detail_load_more_label({}, { locale })}
          </Button>
        </div>
      ) : null}
    </div>
  );
}
