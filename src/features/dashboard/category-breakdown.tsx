'use client';

// CategoryBreakdown: pie chart + legend list cho spending theo category trong tháng.
// Recharts: PieChart với custom colors. Legend kèm icon + amount + pct.
import { PieChart, Pie, Cell, ResponsiveContainer, Tooltip } from 'recharts';
import { getIcon } from '@/features/categories/icon-catalog';
import { getNumberLocale } from '@/lib/format';
import type { CategoryBreakdownItem } from './chart-actions';
import * as m from '@/paraglide/messages';

interface CategoryBreakdownProps {
  data: CategoryBreakdownItem[];
}

function formatCurrency(amount: number): string {
  return new Intl.NumberFormat(getNumberLocale(), {
    style: 'currency',
    currency: 'VND',
    maximumFractionDigits: 0,
  }).format(amount);
}

const PIE_COLORS = [
  'var(--chart-1)', 'var(--chart-2)', 'var(--chart-3)', 'var(--chart-4)', 'var(--chart-5)',
  'color-mix(in srgb, var(--chart-1) 75%, var(--card))',
  'color-mix(in srgb, var(--chart-2) 75%, var(--card))',
  'color-mix(in srgb, var(--chart-3) 75%, var(--card))',
  'color-mix(in srgb, var(--chart-4) 75%, var(--card))',
  'color-mix(in srgb, var(--chart-5) 75%, var(--card))',
  'color-mix(in srgb, var(--chart-1) 75%, var(--foreground))',
  'color-mix(in srgb, var(--chart-2) 75%, var(--foreground))',
  'color-mix(in srgb, var(--chart-3) 75%, var(--foreground))',
  'color-mix(in srgb, var(--chart-4) 75%, var(--foreground))',
  'color-mix(in srgb, var(--chart-5) 75%, var(--foreground))',
];

export function CategoryBreakdown({ data }: CategoryBreakdownProps) {
  if (data.length === 0) {
    return (
      <p className="py-6 text-center text-sm text-muted-foreground">
        {m.chart_pie_empty()}
      </p>
    );
  }

  const total = data.reduce((s, v) => s + v.amount, 0);

  // Pie cần items với màu override theo index
  const pieData = data.map((item, idx) => ({
    ...item,
    fill: PIE_COLORS[idx % PIE_COLORS.length] ?? item.color,
  }));

  return (
    <div className="grid min-w-0 gap-4 sm:grid-cols-[140px_minmax(0,1fr)]">
      <div className="h-40 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              data={pieData}
              dataKey="amount"
              nameKey="name"
              cx="50%"
              cy="50%"
              innerRadius={32}
              outerRadius={64}
              paddingAngle={2}
              stroke="var(--card)"
              strokeWidth={1}
            >
              {pieData.map((entry, index) => (
                <Cell key={`cell-${index}`} fill={entry.fill} />
              ))}
            </Pie>
            <Tooltip
              contentStyle={{
                border: '1px solid var(--border)',
                borderRadius: 12,
                boxShadow: 'var(--shadow-brutal-sm)',
                backgroundColor: 'var(--popover)',
                color: 'var(--popover-foreground)',
                fontSize: 12,
              }}
              formatter={(value) => [
                formatCurrency(Number(value)),
                m.chart_legend_expense(),
              ]}
            />
          </PieChart>
        </ResponsiveContainer>
      </div>

      <ul className="min-w-0 space-y-2">
        {data.slice(0, 8).map((item, idx) => {
          const Icon = getIcon(item.icon_name);
          const color = PIE_COLORS[idx % PIE_COLORS.length] ?? item.color;
          return (
            <li
              key={item.category_id}
              className="grid grid-cols-[1.25rem_minmax(0,1fr)_auto] items-center gap-x-2 gap-y-0.5 text-xs"
            >
              <span
                className="inline-flex size-5 shrink-0 items-center justify-center rounded-md border border-border text-white"
                style={{ backgroundColor: color }}
                aria-hidden="true"
              >
                <Icon className="size-3" />
              </span>
              <span className="min-w-0 flex-1 truncate font-medium">
                {item.name}
              </span>
              <span className="font-mono text-xs font-semibold tabular-nums">
                {item.pct}%
              </span>
              <span className="col-span-2 col-start-2 min-w-0 break-all text-right font-mono text-xs text-muted-foreground tabular-nums">
                {formatCurrency(item.amount)}
              </span>
            </li>
          );
        })}
        {data.length > 8 ? (
          <li className="break-words pt-1 text-xs text-muted-foreground">
            {m.chart_pie_more_count({ count: data.length - 8, total: formatCurrency(total) })}
          </li>
        ) : null}
      </ul>
    </div>
  );
}