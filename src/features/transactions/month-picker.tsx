'use client';

// Keep the previous month visible during URL navigation; skeletons are for initial loading.

import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useTransition, type ReactNode } from 'react';
import { ChevronLeft, ChevronRight, Loader2 } from 'lucide-react';

import { cn } from '@/lib/utils';
import { formatMonthLabel, shiftMonth } from '@/lib/format';
import * as m from '@/paraglide/messages';

interface MonthPickerProps {
  /** Tháng hiện đang xem, YYYY-MM. */
  month: string;
  /** Nội dung sẽ hiển thị khi RSC đã resolve (data tháng). */
  children: ReactNode;
  /** Initial loading fallback. */
  loading: ReactNode;
}

export function MonthPicker({ month, children, loading }: MonthPickerProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [pending, startTransition] = useTransition();

  const navigate = (nextMonth: string) => {
    const params = new URLSearchParams(searchParams.toString());
    params.set('month', nextMonth);
    // Đổi tháng kết thúc khoảng ngày tùy chỉnh và đặt lại phân trang.
    params.delete('before');
    params.delete('page');
    params.delete('start');
    params.delete('end');
    startTransition(() => {
      router.push(`?${params.toString()}`, { scroll: false });
    });
  };

  const prev = shiftMonth(month, -1);
  const next = shiftMonth(month, 1);

  return (
    <div className="space-y-4">
      <div
        className={cn(
          'inline-flex items-center gap-1 overflow-clip rounded-lg border border-border bg-card shadow-brutal-sm transition-opacity',
          pending && 'opacity-60',
        )}
        role="group"
        aria-label={m.transactions_month_current_label({ month })}
        aria-busy={pending}
      >
        <button
          type="button"
          onClick={() => navigate(prev)}
          disabled={pending}
          aria-label={m.transactions_month_prev_aria()}
          className={cn(
            'inline-flex size-9 items-center justify-center text-foreground transition-all',
            'hover:bg-muted focus-visible:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring',
            'disabled:pointer-events-none disabled:opacity-50',
          )}
        >
          {pending ? <Loader2 className="size-4 animate-spin" /> : <ChevronLeft className="size-4" />}
        </button>
        <span
          className="min-w-[7.5rem] px-2 text-center font-heading text-sm font-bold tabular-nums"
          aria-live="polite"
        >
          {formatMonthLabel(month)}
        </span>
        <button
          type="button"
          onClick={() => navigate(next)}
          disabled={pending}
          aria-label={m.transactions_month_next_aria()}
          className={cn(
            'inline-flex size-9 items-center justify-center text-foreground transition-all',
            'hover:bg-muted focus-visible:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring',
            'disabled:pointer-events-none disabled:opacity-50',
          )}
        >
          {pending ? <Loader2 className="size-4 animate-spin" /> : <ChevronRight className="size-4" />}
        </button>
      </div>
      {/* Keep the old month and its label together while the next month loads. */}
      <div aria-busy={pending} inert={pending}
        className={cn('space-y-6 transition-opacity', pending && 'opacity-60')}>
        <Suspense fallback={loading}>{children}</Suspense>
      </div>
    </div>
  );
}
