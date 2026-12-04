'use client';

// ChartCard: panel biểu đồ với tiêu đề và ngữ cảnh tiền tệ.
// Dùng chung cho MonthlyTrend / CategoryBreakdown / AccountBalances.
import type { ReactNode } from 'react';

interface ChartCardProps {
  title: string;
  subtitle?: string;
  children: ReactNode;
  /** Optional badge pill (vd: 'VND') */
  badge?: string;
}

export function ChartCard({ title, subtitle, children, badge }: ChartCardProps) {
  return (
    <div className="min-w-0 rounded-xl border border-border bg-card p-5 shadow-brutal-sm">
      <div className="flex items-start justify-between gap-3 border-b border-border pb-3">
        <div className="min-w-0 break-words">
          <h2 className="font-heading text-xs font-semibold">
            {title}
          </h2>
          {subtitle ? (
            <p className="mt-0.5 text-xs text-muted-foreground">{subtitle}</p>
          ) : null}
        </div>
        {badge ? (
          <span className="inline-flex shrink-0 rounded-lg border border-border bg-secondary px-2 py-0.5 font-mono text-xs font-semibold">
            {badge}
          </span>
        ) : null}
      </div>
      <div className="min-w-0 pt-4">{children}</div>
    </div>
  );
}