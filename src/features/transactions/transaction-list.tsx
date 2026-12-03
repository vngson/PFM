'use client';

// TransactionList: bảng giao dịch.
// - Group theo ngày (occurred_at)
// - Mỗi row hiển thị: icon category (hoặc transfer), tên category, tên tài khoản,
//   note (nếu có), số tiền (+ cho income, − cho expense, ⇄ cho transfer)
// - Dropdown action: sửa + xoá
// Màu trạng thái giúp phân biệt các loại giao dịch.
import { useMemo, useState, useTransition } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  ArrowLeftRight,
  MoreVertical,
  Trash2,
  Pencil,
  Receipt,
} from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  Table,
  TableBody,
  TableCell,
  TableRow,
} from '@/components/ui/table';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';

import { getIcon } from '@/features/categories/icon-catalog';
import type { Transaction } from '@/types/database';
import { OperationDialog } from './operation-dialog';
import { groupTransactions } from './operations';
import { TransactionForm } from './transaction-form';
import { deleteTransaction } from './actions';
import { notify } from '@/lib/toast';
import { formatCurrency, getNumberLocale } from '@/lib/format';
import * as m from '@/paraglide/messages';

interface AccountLite {
  id: string;
  name: string;
  currency_code: string;
  color: string | null;
  icon_name: string | null;
}

interface CategoryLite {
  id: string;
  name: string;
  type: 'income' | 'expense';
  icon_name: string;
  color: string;
}

type Row = Transaction & {
  account: AccountLite;
  category: CategoryLite | null;
};

const TYPE_META: Record<
  Transaction['type'],
  { label: () => string; color: string; badge: 'income' | 'expense' | 'secondary' }
> = {
  income: { label: () => m.transactions_type_income(), color: 'text-income', badge: 'income' },
  expense: { label: () => m.transactions_type_expense(), color: 'text-expense', badge: 'expense' },
  transfer: { label: () => m.transactions_type_transfer(), color: 'text-muted-foreground', badge: 'secondary' },
};

interface TransactionListProps {
  transactions: Row[];
  accounts: AccountLite[];
  categories: CategoryLite[];
  /** Đang trong chế độ filter (chip type hoặc search)? */
  isFiltered?: boolean;
  /** URL để clear filter — dùng khi empty state. */
  clearHref?: string;
}


export function TransactionList({
  transactions,
  accounts,
  categories,
  isFiltered = false,
  clearHref = '/transactions',
}: TransactionListProps) {
  const [pending, startTransition] = useTransition();
  const [operationTransaction, setOperationTransaction] = useState<Transaction | null>(null);
  // Lưu cả object (không chỉ id) để lookup không bị stale khi list re-render.
  const [editingTransaction, setEditingTransaction] = useState<Transaction | null>(null);
  const [deletingTransaction, setDeletingTransaction] = useState<Transaction | null>(null);

  // Group theo ngày + tính tổng thu/chi theo ngày để hiển thị trên header.
  // Transfer không tính vào income/expense (đã là dòng trung chuyển giữa 2 account của cùng user).
  const groups = useMemo(() => groupTransactions(transactions), [transactions]);

  const handleDelete = (id: string) => {
    startTransition(async () => {
      try {
        await deleteTransaction(id);
        notify.success(m.transactions_delete_toast());
        setDeletingTransaction(null);
      } catch (e) {
        notify.error(e instanceof Error ? e.message : m.transactions_err_delete());
        setDeletingTransaction(null);
      }
    });
  };

  if (transactions.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-border p-10 text-center">
        <div className="mx-auto mb-3 inline-flex size-14 items-center justify-center rounded-lg border border-border bg-secondary">
          <Receipt className="size-6" />
        </div>
        <p className="font-heading text-xs font-semibold text-muted-foreground">
          {m.transactions_empty_title()}
        </p>
        <p className="mt-2 text-sm text-muted-foreground">
          {isFiltered ? (
            <>
              {m.transactions_empty_filtered_desc()}{' '}
              <a
                href={clearHref}
                className="font-bold text-foreground underline decoration-2 underline-offset-2"
              >
                {m.transactions_filter_clear_link()}
              </a>
            </>
          ) : (
            m.transactions_empty_unfiltered_desc()
          )}
        </p>
      </div>
    );
  }

  const dateFmt = new Intl.DateTimeFormat(getNumberLocale(), {
    weekday: 'short',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });

  return (
    <div className="space-y-4">
      {groups.map((group) => (
        <div
          key={group.date}
          className="overflow-hidden rounded-xl border border-border bg-card shadow-brutal-sm [&_[data-slot=table-container]]:rounded-none [&_[data-slot=table-container]]:border-0"
        >
          <div className="flex flex-col gap-1 rounded-t-xl border-b border-border bg-secondary px-4 py-2 md:flex-row md:items-center md:justify-between md:gap-0">
            <span className="font-heading text-xs font-semibold">
              {dateFmt.format(new Date(group.date))}
            </span>
            <span className="font-mono text-xs text-muted-foreground">
              {Object.entries(group.byCurrency).map(([code, summary]) => m.transactions_group_day_summary({
                count: summary.count,
                income: formatCurrency(summary.income, code),
                expense: formatCurrency(summary.expense, code),
              })).join(' · ')}
            </span>
          </div>

          {/* Mobile + tablet card view (<lg) — table dùng từ ≥lg 1024px
              để tránh columns tràn ngang viewport 768-1023px. */}
          <div className="space-y-2 p-2 lg:hidden">
            {group.rows.map((row) => {
              const meta = row.operation_role === 'movement' ? { label: m.transactions_operation_movement, color: 'text-muted-foreground', badge: 'secondary' as const } : TYPE_META[row.type];
              const CatIcon = row.category ? getIcon(row.category.icon_name) : null;
              // Chỉ income/expense mới có +/- amount trực tiếp. Transfer là row
              // đặc biệt (legacy): hiển thị ⇄ (neutral). Transfer mới không có
              // type='transfer' nữa — chỉ là 2 row income+expense bình thường.
              const sign = row.type === 'income' ? '+' : row.type === 'expense' ? '−' : '⇄';
              const fallbackColor =
                row.type === 'income' ? 'var(--income)' : row.type === 'expense' ? 'var(--expense)' : 'var(--primary-foreground)';
              const displayLabel = row.operation_role === 'movement' ? (row.operation_kind === 'withdrawal' ? m.transactions_operation_withdrawal() : m.transfer_form_title()) : row.category?.name ?? TYPE_META[row.type].label();
              return (
                <div
                  key={row.id}
                  className="grid grid-cols-[1.5rem_minmax(0,1fr)_auto] grid-rows-[auto_auto_auto] gap-x-2 gap-y-1.5 rounded-xl border border-border bg-card p-3 shadow-brutal-sm"
                >
                  {/* Row 1-3 — Icon (col 1, row-span 3) — 24px gọn */}
                  <div
                    className="row-span-3 flex size-6 shrink-0 items-center justify-center rounded-lg border border-border text-white max-sm:row-span-4"
                    style={{ backgroundColor: row.category?.color ?? fallbackColor }}
                    aria-hidden="true"
                  >
                    {CatIcon ? (
                      <CatIcon className="size-3" />
                    ) : row.type === 'transfer' ? (
                      <ArrowLeftRight className="size-3" />
                    ) : row.type === 'income' ? (
                      <ArrowDownLeft className="size-3" />
                    ) : (
                      <ArrowUpRight className="size-3" />
                    )}
                  </div>

                  {/* Give the label a full row on phones to keep the amount clear. */}
                  <div className="col-start-2 flex min-w-0 items-center gap-x-2 gap-y-0.5 pr-1 max-sm:col-span-2">
                    <span className="truncate font-heading text-sm font-bold">
                      {displayLabel}
                    </span>
                    <Badge variant={meta.badge} className="shrink-0">{meta.label()}</Badge>
                  </div>

                  <div className="col-start-3 row-start-1 flex items-center gap-1 whitespace-nowrap max-sm:col-span-2 max-sm:col-start-2 max-sm:row-start-2 max-sm:justify-between">
                    <span
                      className={`font-heading text-sm font-bold tabular-nums ${meta.color}`}
                    >
                      {sign} {formatCurrency(row.amount, row.account.currency_code)}
                    </span>
                    {/* Keep the action target at least 44px for touch input. */}
                    <DropdownMenu>
                      <DropdownMenuTrigger
                        render={
                          <Button
                            variant="ghost"
                            size="icon"
                            aria-label={m.accounts_actions_aria()}
                            className="size-11 min-h-11 min-w-11 text-muted-foreground hover:text-foreground"
                          />
                        }
                      >
                        <MoreVertical className="size-4" />
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuItem onClick={() => row.operation_id ? setOperationTransaction(row) : setEditingTransaction(row)}>
                          {row.operation_id ? <ArrowLeftRight className="size-4" /> : <Pencil className="size-4" />} {row.operation_id ? m.transactions_operation_view() : m.common_edit()}
                        </DropdownMenuItem>
                        <DropdownMenuItem
                          variant="destructive"
                          onClick={() => setDeletingTransaction(row)}
                        >
                          <Trash2 className="size-4" /> {row.operation_id ? m.transactions_operation_delete() : m.common_delete()}
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </div>

                  {/* Row 2 — Source (account). col-start-2 (cùng cột với text dòng 1)
                       + pl-7 = width icon box (size-6 24px + rounded-lg border mỗi bên = 28px)
                       → text "Momo - Quỹ" bắt đầu ở mép phải icon (thẳng hàng icon).
                       min-h giữ chiều cao ổn định dù account name ngắn hay dài.
                       Transfer thì label đã có sẵn cả from → to → skip dòng này. */}
                  {row.type !== 'transfer' ? (
                    <span className="col-span-2 col-start-2 row-start-2 inline-flex min-h-4 items-center truncate pl-0 text-xs text-muted-foreground max-sm:row-start-3">
                      {row.account.name}
                    </span>
                  ) : null}

                  {/* Row 3 — Description. Cùng left-edge với row 2
                       (thẳng hàng icon), row 3 đúng vị trí. min-h giữ
                       card đều chiều cao dù có note hay không. */}
                  <p className="col-span-2 col-start-2 row-start-3 min-h-4 truncate pl-0 text-xs italic text-muted-foreground max-sm:row-start-4">
                    {row.note ?? ''}
                  </p>
                </div>
              );
            })}
          </div>

          {/* Desktop table view (≥lg) */}
          <div className="hidden lg:block">
            <Table className="table-fixed">
              <TableBody>
                {group.rows.map((row) => {
                  const meta = row.operation_role === 'movement' ? { label: m.transactions_operation_movement, color: 'text-muted-foreground', badge: 'secondary' as const } : TYPE_META[row.type];
                  const CatIcon = row.category ? getIcon(row.category.icon_name) : null;
                  const AccIcon = getIcon(row.account.icon_name ?? '');
                  const sign = row.type === 'income' ? '+' : row.type === 'expense' ? '−' : '⇄';
                  const isTransfer = row.type === 'transfer';
                  const displayLabel = row.operation_role === 'movement' ? (row.operation_kind === 'withdrawal' ? m.transactions_operation_withdrawal() : m.transfer_form_title()) : row.category?.name ?? TYPE_META[row.type].label();
                  return (
                    <TableRow key={row.id}>
                      <TableCell className="whitespace-normal [overflow-wrap:anywhere]">
                        <div className="flex items-center gap-3">
                          <div
                            className="flex size-10 shrink-0 items-center justify-center rounded-lg border border-border text-white"
                            style={{
                              backgroundColor:
                                row.category?.color ??
                                (row.type === 'income' ? 'var(--income)' : row.type === 'expense' ? 'var(--expense)' : 'var(--primary-foreground)'),
                            }}
                            aria-hidden="true"
                          >
                            {CatIcon ? (
                              <CatIcon className="size-5" />
                            ) : isTransfer ? (
                              <ArrowLeftRight className="size-5" />
                            ) : row.type === 'income' ? (
                              <ArrowDownLeft className="size-5" />
                            ) : (
                              <ArrowUpRight className="size-5" />
                            )}
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                              <span className="font-heading text-sm font-bold">
                                {displayLabel}
                              </span>
                              <Badge variant={meta.badge}>{meta.label()}</Badge>
                              {row.note ? (
                                <>
                                  <span className="text-xs text-muted-foreground">·</span>
                                  <span className="text-xs italic text-muted-foreground">
                                    {row.note}
                                  </span>
                                </>
                              ) : null}
                            </div>
                            {isTransfer ? null : (
                              <p className="mt-0.5 inline-flex items-center gap-1.5 text-xs text-muted-foreground">
                                <span
                                  className="inline-flex size-3 shrink-0 items-center justify-center border border-border"
                                  style={{ backgroundColor: row.account.color ?? 'var(--primary-foreground)' }}
                                >
                                  <AccIcon className="size-2 text-white" />
                                </span>
                                {row.account.name}
                              </p>
                            )}
                          </div>
                        </div>
                      </TableCell>
                      <TableCell className={`w-60 whitespace-normal text-right [overflow-wrap:anywhere] font-heading text-base font-bold ${meta.color}`}>
                        {sign} {formatCurrency(row.amount, row.account.currency_code)}
                      </TableCell>
                      <TableCell className="w-60 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          <Button
                            variant="ghost"
                            size="sm"
                            aria-label={row.operation_id ? m.transactions_operation_view() : m.common_edit()}
                            onClick={() => row.operation_id ? setOperationTransaction(row) : setEditingTransaction(row)}
                          >
                            {row.operation_id ? <ArrowLeftRight className="size-3.5" /> : <Pencil className="size-3.5" />} {row.operation_id ? m.transactions_operation_view() : m.common_edit()}
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            aria-label={row.operation_id ? m.transactions_operation_delete() : m.common_delete()}
                            onClick={() => setDeletingTransaction(row)}
                            data-destructive="true"
                          >
                            <Trash2 className="size-3.5" /> {row.operation_id ? m.transactions_operation_delete() : m.common_delete()}
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        </div>
      ))}

      <OperationDialog key={`operation-${operationTransaction?.operation_id ?? 'closed'}`} transaction={operationTransaction} onClose={() => setOperationTransaction(null)} />

      {/* Edit form mở qua state lifting */}
      <TransactionForm
        key={`edit-${editingTransaction?.id ?? 'closed'}`}
        transaction={editingTransaction ?? undefined}
        accounts={accounts}
        categories={categories}
        trigger="hidden"
        open={editingTransaction !== null}
        onOpenChange={(o) => {
          if (!o) setEditingTransaction(null);
        }}
      />

      {/* Delete confirm — render 1 lần ở root để tránh bị Base UI Menu đóng gây unmount */}
      <AlertDialog
        open={deletingTransaction !== null}
        onOpenChange={(o) => {
          if (!o) setDeletingTransaction(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{deletingTransaction?.operation_id ? m.transactions_operation_delete_title() : m.transactions_delete_title()}</AlertDialogTitle>
            <AlertDialogDescription>
              {deletingTransaction?.operation_id ? m.transactions_operation_delete_desc() : m.transactions_delete_desc()}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{m.common_cancel()}</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                if (deletingTransaction) handleDelete(deletingTransaction.id);
              }}
              disabled={pending}
            >
              {pending ? m.common_deleting() : m.common_delete()}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
