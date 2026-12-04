import { getServerLocale } from '@/lib/i18n/server-locale';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { getMonthComparison } from './chart-actions';
import { formatCurrency, formatMonthLabel, getNumberLocale, shiftMonth } from '@/lib/format';
import { buildLocalizedHref } from '@/lib/i18n/locale-path';
import * as m from '@/paraglide/messages';

export async function MonthInsights({ month, data }: { month: string; data?: ReturnType<typeof getMonthComparison> }) {
  const locale = await getServerLocale();
  const comparisons = await (data ?? getMonthComparison(month));
  function href(currency: string, type: 'income' | 'expense', category?: string | null) {
    const params = new URLSearchParams({ month, currency, type, scope: 'actual' });
    if (category !== undefined) params.set('category', category ?? 'none');
    return buildLocalizedHref(`/transactions?${params}`, locale);
  }
  return (
    <section className="my-6 min-w-0 space-y-4 rounded-xl border border-border bg-card p-4 shadow-brutal-sm sm:p-5" aria-labelledby="month-insights-title">
      <div>
        <h2 id="month-insights-title" className="font-heading text-base font-bold">{m.insights_title({}, { locale })}</h2>
        <p className="mt-1 text-sm text-muted-foreground">{m.insights_period({ current: formatMonthLabel(month, locale), previous: formatMonthLabel(shiftMonth(month, -1), locale) }, { locale })}</p>
      </div>
      {comparisons.length === 0 ? <p className="text-sm text-muted-foreground">{m.insights_empty({}, { locale })}</p> : (
        <div className={comparisons.length > 1 ? "grid gap-5 md:grid-cols-2" : "grid gap-5"}>
          {comparisons.map((comparison) => <div key={comparison.currency} className="min-w-0 space-y-3">
            <p className="text-sm font-bold">{comparison.currency}</p>
            <div className="grid gap-3 sm:grid-cols-2">
            {(['income', 'expense'] as const).map((type) => {
              const amount = comparison[type];
              const unfavorable = type === 'expense' ? amount.delta > 0 : amount.delta < 0;
              const color = amount.delta === 0 ? 'text-muted-foreground' : unfavorable ? 'text-expense' : 'text-income';
              const delta = amount.delta === 0 ? m.insights_unchanged({}, { locale }) : amount.delta > 0
                ? m.insights_increased({ amount: formatCurrency(amount.delta, comparison.currency, locale) }, { locale })
                : m.insights_decreased({ amount: formatCurrency(-amount.delta, comparison.currency, locale) }, { locale });
              return <Link prefetch={false} key={type} href={href(comparison.currency, type)} className="flex items-start justify-between gap-3 border-b border-border pb-3 underline-offset-4 hover:underline">
                <span className="min-w-0 break-words [overflow-wrap:anywhere]">
                  <span className="block text-sm font-medium">{type === 'income' ? m.transactions_type_income({}, { locale }) : m.transactions_type_expense({}, { locale })} · {formatCurrency(amount.current, comparison.currency, locale)}</span>
                  <span className={`mt-1 block text-sm ${color}`}>{delta}{amount.percent !== null && amount.delta !== 0 ? ` (${new Intl.NumberFormat(getNumberLocale(locale), { maximumFractionDigits: 1 }).format(Math.abs(amount.percent))}%)` : ''}</span>
                  {amount.previous === 0 && <span className="mt-1 block text-xs text-muted-foreground">{m.insights_no_baseline({}, { locale })}</span>}
                </span>
                <ArrowRight aria-hidden="true" className="mt-1 size-4 shrink-0" />
              </Link>;
            })}
            </div>
            {comparison.largestIncrease ? <Link prefetch={false} href={href(comparison.currency, 'expense', comparison.largestIncrease.id)} className="block break-words text-sm font-medium underline decoration-2 underline-offset-4 [overflow-wrap:anywhere]">
              {m.insights_top_increase({ category: comparison.largestIncrease.name ?? m.transactions_no_category({}, { locale }), amount: formatCurrency(comparison.largestIncrease.delta, comparison.currency, locale) }, { locale })}
            </Link> : <p className="text-sm text-muted-foreground">{m.insights_no_increase({}, { locale })}</p>}
          </div>)}
        </div>
      )}
      <p className="text-xs text-muted-foreground">{m.insights_internal_excluded({}, { locale })}</p>
    </section>
  );
}
