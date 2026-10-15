'use client';

import { useTransition } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import * as m from '@/paraglide/messages';

export function PaginationNav({ page, pageCount, totalCount }: {
  page: number; pageCount: number; totalCount: number;
}) {
  const router = useRouter();
  const params = useSearchParams();
  const [pending, startTransition] = useTransition();
  if (totalCount === 0) return null;

  const navigate = (next: number) => {
    const query = new URLSearchParams(params.toString());
    query.delete('before');
    query.set('page', String(next));
    startTransition(() => router.push(`?${query}`, { scroll: false }));
  };
  const pages = [...new Set([1, page - 1, page, page + 1, pageCount])]
    .filter((value) => value >= 1 && value <= pageCount).sort((a, b) => a - b);

  return (
    <nav aria-label={m.transactions_pagination_label()} aria-busy={pending}
      className="flex flex-wrap items-center justify-center gap-2">
      <p className="w-full text-center text-xs text-muted-foreground" aria-live="polite">
        {m.transactions_pagination_status({ page, pages: pageCount, count: totalCount })}
      </p>
      <Button variant="outline" size="icon-sm" disabled={pending || page === 1}
        onClick={() => navigate(page - 1)} aria-label={m.transactions_page_prev()}>
        <ChevronLeft className="size-4" />
      </Button>
      {pages.map((value, index) => (
        <span key={value} className="inline-flex items-center gap-2">
          {index > 0 && value > pages[index - 1]! + 1 ? <span aria-hidden="true">…</span> : null}
          <Button variant={value === page ? 'secondary' : 'outline'} size="icon-sm"
            aria-current={value === page ? 'page' : undefined}
            aria-label={m.transactions_page_number({ page: value })}
            disabled={pending || value === page} onClick={() => navigate(value)}>{value}</Button>
        </span>
      ))}
      <Button variant="outline" size="icon-sm" disabled={pending || page === pageCount}
        onClick={() => navigate(page + 1)} aria-label={m.transactions_page_next()}>
        <ChevronRight className="size-4" />
      </Button>
    </nav>
  );
}
