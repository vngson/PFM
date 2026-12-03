import { getServerLocale } from '@/lib/i18n/server-locale';
// Dashboard chart sections — async server components tách ra để
// cho phép Suspense streaming từng chart độc lập.
// Each section has its own boundary; pie and top categories share one promise.

import { ChartCard } from '@/features/dashboard/chart-card';
import { Suspense } from 'react';
import { SkeletonCard } from '@/components/ui/skeleton-presets';
import { MonthlyTrendLine } from '@/features/dashboard/monthly-trend-line';
import { CategoryBreakdown } from '@/features/dashboard/category-breakdown';
import { AccountBalances } from '@/features/dashboard/account-balances-bar';
import {
  getAccountBalances,
  getCategoryBreakdown,
  getMonthlyTrend,
} from '@/features/dashboard/chart-actions';
import { getNumberLocale } from '@/lib/format';
import * as m from '@/paraglide/messages';

interface SectionProps {
  y: number;
  m: number;
  trend: ReturnType<typeof getMonthlyTrend>;
  breakdown: ReturnType<typeof getCategoryBreakdown>;
  balances: ReturnType<typeof getAccountBalances>;
}

export function DashboardCharts({ y, m: monthNum, trend, breakdown, balances }: SectionProps) {
  return (
    <div className="grid gap-5 lg:grid-cols-2">
      <Suspense fallback={<SkeletonCard rows={5} />}>
        <TrendChart data={trend} />
      </Suspense>
      <Suspense fallback={<SkeletonCard rows={5} />}>
        <SpendingChart data={breakdown} year={y} month={monthNum} />
      </Suspense>
      <Suspense fallback={<SkeletonCard rows={5} />}>
        <BalanceChart data={balances} />
      </Suspense>
      <Suspense fallback={<SkeletonCard rows={5} />}>
        <TopCategories data={breakdown} />
      </Suspense>
    </div>
  );
}

async function TrendChart({ data }: { data: ReturnType<typeof getMonthlyTrend> }) {
  const locale = await getServerLocale();
  const trend = await data;
  return (
      <ChartCard
        title={m.chart_trend_title({}, { locale })}
        subtitle={m.chart_trend_subtitle({}, { locale })}
        badge={m.chart_trend_badge({}, { locale })}
      >
        <MonthlyTrendLine data={trend} />
      </ChartCard>
  );
}

async function SpendingChart({ data, year, month }: {
  data: ReturnType<typeof getCategoryBreakdown>; year: number; month: number;
}) {
  const locale = await getServerLocale();
  const categoryBreakdown = await data;
  return (
      <ChartCard
        title={m.chart_pie_title({ month, year }, { locale })}
        subtitle={m.chart_pie_subtitle({}, { locale })}
        badge={m.chart_pie_badge({}, { locale })}
      >
        <CategoryBreakdown data={categoryBreakdown} />
      </ChartCard>
  );
}

async function BalanceChart({ data }: { data: ReturnType<typeof getAccountBalances> }) {
  const locale = await getServerLocale();
  const accountBalances = await data;
  return (
      <ChartCard
        title={m.chart_balance_title({}, { locale })}
        subtitle={m.chart_balance_subtitle({}, { locale })}
        badge={m.chart_balance_badge({}, { locale })}
      >
        <AccountBalances data={accountBalances.filter((a) => !a.is_archived)} />
      </ChartCard>
  );
}

async function TopCategories({ data }: { data: ReturnType<typeof getCategoryBreakdown> }) {
  const locale = await getServerLocale();
  const categoryBreakdown = await data;
  return (
      <div className="min-w-0 rounded-xl border border-border bg-card p-5 shadow-brutal-sm">
        <div className="flex items-center justify-between border-b border-border pb-3">
          <div>
            <h2 className="font-heading text-xs font-semibold">
              {m.chart_top_title({}, { locale })}
            </h2>
            <p className="mt-0.5 text-xs text-muted-foreground">
              {m.chart_top_subtitle({}, { locale })}
            </p>
          </div>
        </div>
        {categoryBreakdown.length === 0 ? (
          <p className="py-6 text-center text-sm text-muted-foreground">
            {m.chart_top_empty({}, { locale })}
          </p>
        ) : (
          <ul className="mt-4 space-y-2">
            {categoryBreakdown.slice(0, 5).map((item, idx) => (
              <li
                key={item.category_id}
                className="grid grid-cols-[minmax(0,1fr)_minmax(0,auto)] items-start gap-3 border-b border-border pb-2 last:border-b-0"
              >
                <div className="flex min-w-0 items-center gap-2">
                  <span className="inline-flex size-6 shrink-0 items-center justify-center rounded-lg border border-border bg-secondary font-mono text-xs font-semibold">
                    {idx + 1}
                  </span>
                  <span className="truncate font-medium">{item.name}</span>
                </div>
                <div className="flex min-w-0 flex-col items-end gap-1 text-right">
                  <span className="font-mono text-xs font-semibold tabular-nums">
                    {item.pct}%
                  </span>
                  <span className="max-w-full break-all font-heading text-sm font-bold tabular-nums">
                    {new Intl.NumberFormat(getNumberLocale(locale), {
                      maximumFractionDigits: 1,
                    }).format(item.amount)}
                    {m.dashboard_currency_suffix({}, { locale })}
                  </span>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
  );
}
