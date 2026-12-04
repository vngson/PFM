'use client';

// AccountBalances: horizontal bar list cho số dư từng account.
// Custom render (không dùng recharts BarChart) để control typography tốt hơn —
// vẫn có thể swap sang recharts sau nếu cần hover tooltip.
import { getIcon } from '@/features/categories/icon-catalog';
import { formatCurrency } from '@/lib/format';
import type { AccountBalanceItem } from './chart-actions';
import * as m from '@/paraglide/messages';

interface AccountBalancesProps {
  data: AccountBalanceItem[];
}

export function AccountBalances({ data }: AccountBalancesProps) {
  if (data.length === 0) {
    return (
      <p className="py-6 text-center text-sm text-muted-foreground">
        {m.chart_balance_empty()}
      </p>
    );
  }

  // Compare balances only within the same currency.
  const maxByCurrency = data.reduce<Record<string, number>>((max, account) => {
    max[account.currency_code] = Math.max(max[account.currency_code] ?? 0, Math.abs(account.current_balance));
    return max;
  }, {});
  const totalByCurrency = data.reduce<Record<string, number>>((acc, d) => {
    acc[d.currency_code] = (acc[d.currency_code] ?? 0) + d.current_balance;
    return acc;
  }, {});

  return (
    <div className="space-y-4">
      {Object.entries(totalByCurrency).map(([code, total]) => (
        <div
          key={code}
          className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 rounded-xl border border-border bg-secondary px-3 py-2"
        >
          <span className="font-heading text-[10px] font-bold text-muted-foreground">
            {m.chart_balance_total({ code })}
          </span>
          <span
            className={`min-w-0 break-all font-heading text-base font-bold ${
              total >= 0 ? 'text-foreground' : 'text-expense'
            }`}
          >
            {formatCurrency(total, code)}
          </span>
        </div>
      ))}

      {Object.keys(totalByCurrency).sort().map((code) => (
        <section key={code} aria-label={code} className="space-y-2.5">
          {Object.keys(totalByCurrency).length > 1 && <h3 className="text-sm font-semibold">{code}</h3>}
        <ul className="space-y-2.5">
          {data.filter((account) => account.currency_code === code).map((acc) => {
            const Icon = getIcon(acc.icon_name ?? '');
            const widthPct = Math.min((Math.abs(acc.current_balance) / (maxByCurrency[acc.currency_code] || 1)) * 100, 100);
            const negative = acc.current_balance < 0;
            return (
              <li key={acc.id} className="space-y-1">
                <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 text-xs">
                  <div className="flex min-w-0 flex-1 items-center gap-2">
                    <span
                      className="inline-flex size-5 shrink-0 items-center justify-center rounded-md border border-border text-white"
                      style={{ backgroundColor: acc.color ?? 'var(--foreground)' }}
                      aria-hidden="true"
                    >
                      <Icon className="size-3" />
                    </span>
                    <span className="truncate font-medium">
                      {acc.name}
                      {acc.is_archived ? (
                        <span className="ml-1 text-[10px] text-muted-foreground">
                          {m.common_archived_suffix()}
                        </span>
                      ) : null}
                    </span>
                  </div>
                  <span
                    className={`max-w-full break-all font-mono text-xs font-semibold tabular-nums ${
                      negative ? 'text-expense' : 'text-foreground'
                    }`}
                  >
                    {formatCurrency(acc.current_balance, acc.currency_code)}
                  </span>
                </div>
                <div
                  className="h-2 w-full overflow-hidden rounded-xl border border-border bg-muted"
                  aria-hidden="true"
                >
                  <div
                    className={`h-full ${negative ? 'bg-expense' : 'bg-foreground'}`}
                    style={{ width: `${widthPct}%` }}
                  />
                </div>
              </li>
            );
          })}
        </ul>
        </section>
      ))}
    </div>
  );
}
