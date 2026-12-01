import { getServerLocale } from '@/lib/i18n/server-locale';
// Trang quản lý giao dịch — Server Component fetch summary + list, Client Component render UI.
// Bộ lọc lưu trên URL; khoảng ngày tùy chỉnh thay thế tháng, phân trang 50 dòng.
// Neo-brutalism: bordered shadow cards cho summary chips, group theo ngày.
// Full i18n qua Paraglide messages + locale-aware formatters.
//
// MonthPicker là client wrapper quản lý useTransition: khi user bấm prev/next
// tháng, MonthPicker toggle giữa `children` (RSC content) và `loading` (skeleton)
// dựa trên pending state → skeleton hiển thị ngay lập tức, không phụ thuộc
// Next.js soft-navigation cache.
import Link from 'next/link';
import { TrendingUp, TrendingDown, Wallet } from 'lucide-react';

import {
  getMonthSummary,
  listActiveAccounts,
  listCategoriesForSelect,
  listTransactions,
} from '@/features/transactions/actions';
import { listAtmFeeCategories, listWithdrawalBankOptions } from '@/features/withdrawal/actions';
import { WithdrawalForm } from '@/features/withdrawal/withdrawal-form';
import { TransferForm } from '@/features/transfer/transfer-form';
import type { Transaction } from '@/types/database';
import { TransactionForm } from '@/features/transactions/transaction-form';
import { TransactionList } from '@/features/transactions/transaction-list';
import { FilterChipRow } from '@/features/transactions/filter-chip-row';
import { MonthPicker } from '@/features/transactions/month-picker';
import { SearchBox } from '@/features/transactions/search-box';
import { TransactionPagination } from '@/features/transactions/transaction-pagination';
import { AdvancedFilters } from '@/features/transactions/advanced-filters';
import { parseTransactionFilters, parseTransactionType, hasTransactionFilters, type TransactionSearchParams } from '@/features/transactions/filters';
import { ExportButton } from '@/features/export/export-button';
import { exportTransactionsCSV } from '@/features/export/actions';
import { SkeletonList, SkeletonStat } from '@/components/ui/skeleton-presets';
import { formatCurrency } from '@/lib/format';
import { buildLocalizedHref } from '@/lib/i18n/locale-path';
import * as m from '@/paraglide/messages';

function currentMonth(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

const PAGE_SIZE = 50;

interface TransactionsPageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

export default async function TransactionsPage({ searchParams }: TransactionsPageProps) {
  const locale = await getServerLocale();
  const raw = await searchParams;
  const sp: TransactionSearchParams = Object.fromEntries(
    Object.entries(raw).map(([key, value]) => [key, typeof value === 'string' ? value : undefined]),
  );
  const month = sp.month && /^\d{4}-(0[1-9]|1[0-2])$/.test(sp.month) ? sp.month : currentMonth();

  const typeFilter = parseTransactionType(sp.type);
  const qFilter = (sp.q ?? '').trim().slice(0, 80); // giới hạn 80 chars tránh query quá dài
  const filters = parseTransactionFilters(sp);
  const page = sp.page && /^\d{1,6}$/.test(sp.page) ? Math.max(1, Number(sp.page)) : 1;

  const summaryPromise = getMonthSummary(month);
  const txnPromise = listTransactions({ month, type: typeFilter, q: qFilter, ...filters, offset: (page - 1) * PAGE_SIZE, limit: PAGE_SIZE });
  const [accounts, categories, atmCategories, bankOptions] = await Promise.all([
    listActiveAccounts(),
    listCategoriesForSelect(),
    listAtmFeeCategories(),
    listWithdrawalBankOptions(),
  ]);

  return (
    <div className="space-y-6 px-4 py-6 md:px-6 md:py-8 lg:mx-auto lg:max-w-6xl">
      <div className="flex flex-col gap-3 md:flex-row md:flex-wrap md:items-center md:justify-between">
        <div>
          <div className="mb-2 inline-flex border-2 border-border bg-secondary px-3 py-1 shadow-brutal-sm">
            <span className="font-heading text-xs font-bold uppercase tracking-wider">
              {m.nav_transactions({}, { locale })}
            </span>
          </div>
          <h1 className="mt-3 font-heading text-4xl font-bold uppercase leading-tight tracking-tight">
            {m.transactions_page_title({}, { locale })}
          </h1>
          <p className="mt-2 text-sm text-muted-foreground">
            {m.transactions_page_subtitle({}, { locale })}
          </p>
        </div>
        <TransactionForm
          accounts={accounts}
          categories={categories}
          trigger="create"
        />
        <div className="flex flex-wrap items-center gap-2">
          {/* width: full bên trái, actions wrap xuống dòng mới <md
             để "RÚT TIỀN / CHUYỂN TIỀN / XUẤT CSV" không bị cắt ở 390px. */}
          <WithdrawalForm
            accounts={accounts}
            atmCategories={atmCategories}
            bankOptions={bankOptions}
          />
          <TransferForm accounts={accounts} categories={categories} />
          <ExportButton action={exportTransactionsCSV} />
        </div>
      </div>

      {/* MonthPicker: client wrapper toggle giữa loading skeleton và RSC content
          dựa trên useTransition.pending — skeleton hiện NGAY khi bấm prev/next. */}
      <MonthPicker
        month={month}
        loading={
          <div className="space-y-6" aria-busy="true">
            <div className="space-y-3">
              <SkeletonStat />
            </div>
            <div className="h-12 w-full border-2 border-border bg-muted" />
            <SkeletonList items={6} />
          </div>
        }
      >
        <TransactionsMonthView
          month={month}
          typeFilter={typeFilter}
          qFilter={qFilter}
          filters={filters}
          page={page}
          accounts={accounts}
          categories={categories}
          summaryPromise={summaryPromise}
          txnPromise={txnPromise}
        />
      </MonthPicker>

      {accounts.length === 0 ? (
        <p className="mt-2 text-center text-xs text-muted-foreground">
          {m.dashboard_create_account_link({}, { locale })}{' '}
          <Link href={buildLocalizedHref("/accounts", locale)} className="font-bold text-foreground underline decoration-2 underline-offset-2">
            {m.accounts_create_btn({}, { locale })} →
          </Link>
        </p>
      ) : null}
    </div>
  );
}

interface TransactionsMonthViewProps {
  month: string;
  typeFilter: Transaction['type'] | undefined;
  qFilter: string;
  filters: ReturnType<typeof parseTransactionFilters>;
  page: number;
  accounts: Awaited<ReturnType<typeof listActiveAccounts>>;
  categories: Awaited<ReturnType<typeof listCategoriesForSelect>>;
  summaryPromise: ReturnType<typeof getMonthSummary>;
  txnPromise: ReturnType<typeof listTransactions>;
}

/** Stream the ledger independently of the page header and action forms. */
async function TransactionsMonthView({
  month,
  typeFilter,
  qFilter,
  filters,
  page,
  accounts,
  categories,
  summaryPromise,
  txnPromise,
}: TransactionsMonthViewProps) {
  const locale = await getServerLocale();
  const [summary, txnResult] = await Promise.all([summaryPromise, txnPromise]);
  const isFiltered = !!typeFilter || !!qFilter || hasTransactionFilters(filters);
  const clearHref = buildLocalizedHref(`/transactions?month=${month}`, locale);

  return (
    <>
      {/* Summary chips theo currency (luôn cả tháng, không filter type).
          Mobile: mỗi SummaryCard full-width — padding đều 2 bên, chip dài ra.
          PC: 3 cards ngang compact, width cap bằng `lg:w-fit lg:min-w-[28rem]`
          + `lg:divide-x-2` (3-cột ngang) — tránh giãn hết max-w-6xl của page
          (~1152px) làm cards phình quá to. UI-UX ProMax: left-aligned,
          compact, content list bên dưới giữ full-width bình thường. */}
      <div className="space-y-3">
        <p className="text-xs text-muted-foreground">{m.transactions_summary_month({ month }, { locale })}</p>
        {Object.keys(summary.byCurrency).length === 0 ? (
          <div className="border-2 border-dashed border-border bg-muted/40 px-4 py-3 text-sm text-muted-foreground">
            {m.transactions_empty_desc({}, { locale })}
          </div>
        ) : (
          Object.entries(summary.byCurrency).map(([code, s]) => (
            <SummaryCard
              key={code}
              code={code}
              income={s.income}
              expense={s.expense}
              net={s.net}
              count={s.count}
            />
          ))
        )}
      </div>

      {/* Desktop: bộ lọc loại, tìm kiếm và mở bộ lọc nâng cao trên cùng một hàng. */}
      <div className="my-5 grid gap-4 lg:grid-cols-[auto_minmax(0,1fr)_auto] lg:items-center lg:gap-x-6">
        <FilterChipRow
          currentType={typeFilter ?? null}
        />
        <SearchBox
          defaultValue={qFilter}
          placeholder={m.transactions_search_placeholder({}, { locale })}
        />
        <AdvancedFilters accounts={accounts} categories={categories} />
        {isFiltered && <Link href={clearHref} className="text-sm font-bold underline underline-offset-4 lg:col-span-3">{m.transactions_filter_reset({}, { locale })}</Link>}
      </div>

      <TransactionList
        transactions={txnResult.rows}
        accounts={accounts}
        categories={categories}
        isFiltered={isFiltered}
        clearHref={clearHref}
      />

      {(page > 1 || txnResult.hasMore) && (
        <TransactionPagination page={page} hasMore={txnResult.hasMore} />
      )}
    </>
  );
}

async function SummaryCard({
  code,
  income,
  expense,
  net,
  count,
}: {
  code: string;
  income: number;
  expense: number;
  net: number;
  count: number;
}) {
  const locale = await getServerLocale();
  return (
    // Mobile (<md): flex-col — 3 hàng dọc, m�i hàng 1 item (THU / CHI / RÒNG).
    // Tránh tràn khi số tiền VND dài (vd 23.722.421 ₫) ở viewport ~390px.
    // ≥sm: flex-row 3 đoạn ngang, border-r-2 ngăn giữa các cột.
    <div className="flex flex-col divide-y-2 divide-border border-2 border-border bg-card shadow-brutal-sm sm:max-w-fit sm:min-w-[26rem] sm:flex-row sm:items-stretch sm:divide-x-2 sm:divide-y-0">
      <div className="flex items-center justify-between gap-2 bg-income/10 px-4 py-2.5 sm:flex-col sm:justify-center sm:gap-1 sm:border-r-2 sm:border-border sm:px-5 sm:py-3">
        <div className="flex items-center gap-1.5 text-income">
          <TrendingUp className="size-3.5 shrink-0" />
          <span className="font-heading text-xs font-bold uppercase tracking-wider">{m.chart_legend_income({}, { locale })}</span>
        </div>
        <span className="whitespace-nowrap font-heading text-base font-bold text-income sm:text-xl tabular-nums">
          {formatCurrency(income, code, locale)}
        </span>
      </div>
      <div className="flex items-center justify-between gap-2 bg-expense/10 px-4 py-2.5 sm:flex-col sm:justify-center sm:gap-1 sm:border-r-2 sm:border-border sm:px-5 sm:py-3">
        <div className="flex items-center gap-1.5 text-expense">
          <TrendingDown className="size-3.5 shrink-0" />
          <span className="font-heading text-xs font-bold uppercase tracking-wider">{m.chart_legend_expense({}, { locale })}</span>
        </div>
        <span className="whitespace-nowrap font-heading text-base font-bold text-expense sm:text-xl tabular-nums">
          {formatCurrency(expense, code, locale)}
        </span>
      </div>
      <div className="flex items-center justify-between gap-2 bg-muted/40 px-4 py-2.5 sm:flex-col sm:justify-center sm:gap-1 sm:px-5 sm:py-3">
        <div className="flex items-center gap-1.5 text-muted-foreground">
          <Wallet className="size-3.5 shrink-0" />
          <span className="font-heading text-xs font-bold uppercase tracking-wider">
            {m.chart_legend_net({}, { locale })} ({count})
          </span>
        </div>
        <span
          className={`whitespace-nowrap font-heading text-base font-bold tabular-nums sm:text-xl ${net >= 0 ? 'text-income' : 'text-expense'}`}
        >
          {net >= 0 ? '+' : '−'}
          {formatCurrency(Math.abs(net), code, locale)}
        </span>
      </div>
    </div>
  );
}
