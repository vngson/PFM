import { getServerLocale } from '@/lib/i18n/server-locale';
// Dashboard: stat cards + 3 chart (income/expense trend, category pie, account balances) + quick actions.
// Charts wrap trong Suspense để streaming từng phần, với skeleton fallback.
// Full i18n qua Paraglide messages + locale-aware format.
//
// MonthPicker là client wrapper quản lý useTransition: khi user bấm prev/next
// tháng, MonthPicker toggle giữa `children` (DashboardMonthView) và `loading`
// (skeleton) dựa trên pending → skeleton hiện NGAY khi bấm, không phụ thuộc
// Next.js soft-navigation cache. Header + quick actions không phụ thuộc month.
import Link from 'next/link';
import { Suspense } from 'react';
import { Wallet, Tag, ArrowRight, Receipt, Target, TrendingUp, TrendingDown } from 'lucide-react';

import { createClient, getUser } from '@/lib/supabase/server';
import { listActiveAccounts, listCategoriesForSelect } from '@/features/transactions/queries';
import { SkeletonCard, SkeletonStat } from '@/components/ui/skeleton-presets';
import { MonthInsights } from '@/features/dashboard/month-insights';
import { DashboardCharts } from '@/features/dashboard/dashboard-charts';
import { getMonthSummary } from '@/features/transactions/actions';
import { getAccountBalances, getCategoryBreakdown, getMonthlyTrend, getMonthComparison } from '@/features/dashboard/chart-actions';
import { MonthPicker } from '@/features/transactions/month-picker';
import { OnboardingWizard } from '@/features/onboarding/wizard';
import { QuickEntryButton } from '@/features/dashboard/quick-entry-button';
import { convertToVND } from '@/lib/fx';
import { formatCurrency, formatMonthLabel } from '@/lib/format';
import { buildLocalizedHref } from '@/lib/i18n/locale-path';
import * as m from '@/paraglide/messages';

function currentMonth(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ month?: string }>;
}) {
  const locale = await getServerLocale();
  const supabase = await createClient();
  const sp = await searchParams;
  const {
    data: { user },
  } = await getUser();

  // Guard: layout nên redirect khi user null, nhưng RSC streaming có thể render
  // DashboardPage song song trước khi redirect hoàn tất. Tránh null.id crash bằng
  // early return; layout redirect sẽ replace response.
  if (!user) {
    return null;
  }

  // Tính range tháng cho summary transaction — URL ?month=YYYY-MM override,
  // fallback về tháng hiện tại nếu không có.
  const month = sp.month && /^\d{4}-(0[1-9]|1[0-2])$/.test(sp.month) ? sp.month : currentMonth();

  // Start independent reads together, before waiting for the header/profile.
  const balances = getAccountBalances();
  const summary = getMonthSummary(month);
  const comparison = getMonthComparison(month);
  const trend = getMonthlyTrend(12);
  const breakdown = getCategoryBreakdown(month);

  // Fetch dữ liệu KHÔNG phụ thuộc month (header + onboarding + accounts list) ở
  // parent để render ngay frame đầu.
  const [{ data: profile }, fullAccounts, fullCategories] =
    await Promise.all([
      supabase
        .from('profiles')
        .select('username, full_name, currency_code')
        .eq('id', user!.id)
        .single(),
      listActiveAccounts(),
      listCategoriesForSelect(),
    ]);

  return (
    <div className="perlora-dashboard space-y-8 px-4 py-6 md:px-6 md:py-8 lg:mx-auto lg:max-w-6xl">
      {/* Onboarding cho first-time user (0 accounts + 0 categories). */}
      <OnboardingWizard
        accounts={(fullAccounts ?? []) as never}
        categories={(fullCategories ?? []) as never}
      />

      {/* Header */}
      <div className="perlora-welcome relative lg:pr-80">
        <div className="perlora-eyebrow">{m.dashboard_heritage_context({}, { locale })}</div>
        <h1 className="font-heading text-3xl font-bold leading-tight tracking-tight">
          {m.greeting_hello({ name: profile?.full_name ?? profile?.username ?? m.greeting_fallback_name({}, { locale }) }, { locale })}
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          {m.dashboard_today({}, { locale })} · Email: <span className="font-medium text-foreground">{user!.email}</span>
          {' · '}
          {m.dashboard_currency_label({}, { locale })}:{' '}
          <span className="font-medium text-foreground">
            {profile?.currency_code ?? 'VND'}
          </span>
        </p>
        <div aria-hidden="true" className="lac-birds-pattern pointer-events-none absolute -bottom-8 right-0 h-8 w-48 opacity-25 lg:bottom-auto lg:top-2 lg:h-20 lg:w-72 dark:opacity-20" />
        <QuickEntryButton />
      </div>

      {/* MonthPicker: client wrapper toggle giữa loading skeleton và RSC content
          dựa trên useTransition.pending — skeleton hiện NGAY khi bấm prev/next. */}
      <MonthPicker
        month={month}
        loading={
          <div className="space-y-8" aria-busy="true">
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              <SkeletonStat />
              <SkeletonStat />
              <SkeletonStat />
            </div>
            <div className="grid gap-5 lg:grid-cols-2">
              <SkeletonCard rows={5} />
              <SkeletonCard rows={5} />
              <SkeletonCard rows={5} />
              <SkeletonCard rows={5} />
            </div>
          </div>
        }
      >
        <DashboardMonthView month={month} balances={balances} summary={summary}
          comparison={comparison} trend={trend} breakdown={breakdown} />
      </MonthPicker>

      {/* Quick actions */}
      <div className="rounded-xl border border-border bg-card p-6 shadow-brutal">
        <h2 className="font-heading text-xs font-semibold text-muted-foreground">
          {m.dashboard_quick_section({}, { locale })}
        </h2>
        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Link
            prefetch={false}
            href={buildLocalizedHref("/accounts", locale)}
            className="inline-flex h-12 items-center justify-between rounded-lg border border-border bg-background px-4 font-heading text-xs font-semibold transition-all shadow-brutal-sm hover:bg-secondary hover:shadow-brutal"
          >
            {m.dashboard_quick_accounts({}, { locale })} <ArrowRight className="size-4" />
          </Link>
          <Link
            prefetch={false}
            href={buildLocalizedHref("/categories", locale)}
            className="inline-flex h-12 items-center justify-between rounded-lg border border-border bg-background px-4 font-heading text-xs font-semibold transition-all shadow-brutal-sm hover:bg-secondary hover:shadow-brutal"
          >
            {m.dashboard_quick_categories({}, { locale })} <ArrowRight className="size-4" />
          </Link>
          <Link
            prefetch={false}
            href={buildLocalizedHref("/transactions", locale)}
            className="inline-flex h-12 items-center justify-between rounded-lg border border-border bg-background px-4 font-heading text-xs font-semibold transition-all shadow-brutal-sm hover:bg-secondary hover:shadow-brutal"
          >
            <span className="flex items-center gap-2">
              <Receipt className="size-4" /> {m.dashboard_quick_transactions({}, { locale })}
            </span>
            <ArrowRight className="size-4" />
          </Link>
          <Link
            prefetch={false}
            href={buildLocalizedHref("/budgets", locale)}
            className="inline-flex h-12 items-center justify-between rounded-lg border border-border bg-background px-4 font-heading text-xs font-semibold transition-all shadow-brutal-sm hover:bg-secondary hover:shadow-brutal"
          >
            <span className="flex items-center gap-2">
              <Target className="size-4" /> {m.dashboard_quick_budgets({}, { locale })}
            </span>
            <ArrowRight className="size-4" />
          </Link>
        </div>
      </div>
    </div>
  );
}

interface DashboardMonthViewProps {
  month: string;
  balances: ReturnType<typeof getAccountBalances>;
  summary: ReturnType<typeof getMonthSummary>;
  comparison: ReturnType<typeof getMonthComparison>;
  trend: ReturnType<typeof getMonthlyTrend>;
  breakdown: ReturnType<typeof getCategoryBreakdown>;
}

/** Phần nội dung phụ thuộc tháng — fetch stat cards + month range + categories count,
 * render UI. Tách riêng để khi URL ?month=YYYY-MM đổi, React Suspense ở parent
 * show skeleton thay vì hiển thị data tháng cũ trong khi RSC mới đang fetch. */
async function DashboardMonthView({ month, balances, summary: summaryPromise, comparison, trend, breakdown }: DashboardMonthViewProps) {
  const locale = await getServerLocale();
  const [y, monthNum] = month.split('-').map(Number);
  const [accountBalances, categories, summary] = await Promise.all([
    balances, listCategoriesForSelect(), summaryPromise,
  ]);
  const accounts = accountBalances.filter((account) => !account.is_archived);

  // Tính tổng số dư theo currency
  const totalByCurrency = (accounts ?? []).reduce<Record<string, number>>(
    (acc, a) => {
      acc[a.currency_code] = (acc[a.currency_code] ?? 0) + a.current_balance;
      return acc;
    },
    {},
  );

  // Tổng số dư quy đổi về VND (unified balance)
  const totalVnd = Object.entries(totalByCurrency).reduce((sum, [code, val]) => {
    const v = convertToVND(val, code);
    return sum + (v ?? 0);
  }, 0);

  // Tính thu/chi ròng tháng đang xem theo currency
  const monthByCurrency = summary.byCurrency;

  // Thu/chi ròng tháng đang xem quy đổi về VND
  const monthNetVnd = Object.entries(monthByCurrency).reduce((sum, [code, s]) => {
    const v = convertToVND(s.net, code);
    return sum + (v ?? 0);
  }, 0);

  const expenseCount = (categories ?? []).filter((c) => c.type === 'expense').length;
  const incomeCount = (categories ?? []).filter((c) => c.type === 'income').length;
  const txnCount = summary.count;

  return (
    <>
      {/* Stat cards */}
      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {/* Tổng số dư */}
        <div className="perlora-balance rounded-xl border border-border bg-card p-6 text-card-foreground shadow-brutal">
          <div className="flex items-center justify-between border-b border-border pb-3">
            <h2 className="font-heading text-xs font-semibold">
              {m.dashboard_stat_balance({}, { locale })}
            </h2>
            <div className="inline-flex size-9 items-center justify-center rounded-lg border border-border bg-secondary">
              <Wallet className="size-4" />
            </div>
          </div>
          {Object.keys(totalByCurrency).length === 0 ? (
            <>
              <p className="mt-4 font-heading text-4xl font-bold">—</p>
              <p className="mt-2 text-xs text-muted-foreground">
                {m.dashboard_no_accounts({}, { locale })}{' '}
                <Link href={buildLocalizedHref("/accounts", locale)} className="font-bold text-foreground underline decoration-2 underline-offset-2">
                  {m.dashboard_create_account_link({}, { locale })}
                </Link>
              </p>
            </>
          ) : (
            <div className="mt-4 space-y-1">
              {Object.entries(totalByCurrency).map(([code, total]) => (
                <p key={code} className="[overflow-wrap:anywhere] font-heading text-3xl font-bold">
                  {formatCurrency(total, code, locale)}
                </p>
              ))}
              {Object.keys(totalByCurrency).some((code) => code !== 'VND') && (
                <p className="[overflow-wrap:anywhere] pt-1 font-heading text-2xl font-bold text-foreground">
                  ≈ {formatCurrency(totalVnd, 'VND', locale)}
                </p>
              )}
              <p className="pt-2 text-xs font-medium text-muted-foreground">
                {m.dashboard_active_accounts({ count: accounts?.length ?? 0 }, { locale })}
              </p>
            </div>
          )}
        </div>

        {/* Thu chi theo tháng đang xem */}
        <div className="perlora-cashflow rounded-xl border border-border bg-card p-6 text-card-foreground shadow-brutal">
          <div className="flex items-center justify-between border-b border-border pb-3">
            <h2 className="font-heading text-xs font-semibold">
              {m.dashboard_stat_monthly({ month: formatMonthLabel(month, locale) }, { locale })}
            </h2>
            <div className="inline-flex size-9 items-center justify-center rounded-lg border border-border bg-secondary">
              <TrendingUp className="size-4" />
            </div>
          </div>
          {Object.keys(monthByCurrency).length === 0 ? (
            <>
              <p className="mt-4 font-heading text-4xl font-bold">—</p>
              <p className="mt-2 text-xs text-muted-foreground">
                {m.dashboard_no_txns({}, { locale })}{' '}
                <Link href={buildLocalizedHref("/transactions", locale)} className="font-bold text-foreground underline decoration-2 underline-offset-2">
                  {m.dashboard_record_txn_link({}, { locale })}
                </Link>
              </p>
            </>
          ) : (
            <div className="mt-4 space-y-3">
              {Object.entries(monthByCurrency).map(([code, s]) => (
                <div key={code} className="space-y-1">
                  <p
                    className={`[overflow-wrap:anywhere] font-heading text-2xl font-bold ${s.net >= 0 ? 'text-income' : 'text-expense'}`}
                  >
                    {s.net >= 0 ? '+' : '−'}
                    {formatCurrency(Math.abs(s.net), code, locale)}
                  </p>
                  <div className="flex flex-wrap items-center gap-3 text-xs">
                    <span className="inline-flex min-w-0 [overflow-wrap:anywhere] items-center gap-1 font-medium text-income">
                      <TrendingUp className="size-3" />
                      {formatCurrency(s.income, code, locale)}
                    </span>
                    <span className="inline-flex min-w-0 [overflow-wrap:anywhere] items-center gap-1 font-medium text-expense">
                      <TrendingDown className="size-3" />
                      {formatCurrency(s.expense, code, locale)}
                    </span>
                  </div>
                </div>
              ))}
              {Object.keys(monthByCurrency).length > 1 && (
                <p
                  className={`pt-1 font-heading text-xl font-bold ${monthNetVnd >= 0 ? 'text-income' : 'text-expense'}`}
                >
                  ≈ {monthNetVnd >= 0 ? '+' : '−'}
                  {formatCurrency(Math.abs(monthNetVnd), 'VND', locale)}
                </p>
              )}
              <p className="pt-2 text-xs font-medium text-muted-foreground">
                {m.dashboard_txn_count_month({ count: txnCount }, { locale })}
              </p>
            </div>
          )}
        </div>
        {/* Categories */}
        <div className="perlora-categories rounded-xl border border-border bg-card p-6 text-card-foreground shadow-brutal">
          <div className="flex items-center justify-between border-b border-border pb-3">
            <h2 className="font-heading text-xs font-semibold">
              {m.dashboard_stat_categories({}, { locale })}
            </h2>
            <div className="inline-flex size-9 items-center justify-center rounded-lg border border-border bg-accent text-accent-foreground">
              <Tag className="size-4" />
            </div>
          </div>
          {(categories?.length ?? 0) === 0 ? (
            <>
              <p className="mt-4 font-heading text-4xl font-bold">—</p>
              <p className="mt-2 text-xs text-muted-foreground">
                {m.categories_empty_title({}, { locale })}{' '}
                <Link href={buildLocalizedHref("/categories", locale)} className="font-bold text-foreground underline decoration-2 underline-offset-2">
                  {m.dashboard_create_account_link({}, { locale })}
                </Link>
              </p>
            </>
          ) : (
            <>
              <p className="mt-4 font-heading text-4xl font-bold">{categories?.length}</p>
              <p className="mt-2 text-xs font-medium text-muted-foreground">
                <span className="font-bold text-expense">{m.dashboard_stat_categories_expense({ count: expenseCount }, { locale })}</span>
                {' · '}
                <span className="font-bold text-income">{m.dashboard_stat_categories_income({ count: incomeCount }, { locale })}</span>
              </p>
            </>
          )}
        </div>

      </div>

      {/* Charts grid — stream với skeleton fallback */}
      <Suspense
        fallback={
          <div className="grid gap-5 lg:grid-cols-2">
            <SkeletonCard rows={5} />
            <SkeletonCard rows={5} />
            <SkeletonCard rows={5} />
            <SkeletonCard rows={5} />
          </div>
        }
      >
        <DashboardCharts y={y} m={monthNum} trend={trend} breakdown={breakdown} balances={balances} />
      </Suspense>
      <Suspense fallback={<SkeletonCard rows={3} />}>
        <MonthInsights month={month} data={comparison} />
      </Suspense>
    </>
  );
}
