'use client';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { buildLocalizedHref, getLocale } from '@/lib/i18n/locale-path';
import * as m from '@/paraglide/messages';

export function TransactionPagination({ page, hasMore }: { page: number; hasMore: boolean }) {
  const searchParams = useSearchParams();
  function href(nextPage: number) {
    const params = new URLSearchParams(searchParams.toString());
    params.delete('before');
    if (nextPage === 1) params.delete('page');
    else params.set('page', String(nextPage));
    return buildLocalizedHref(`/transactions?${params}`, getLocale());
  }

  return (
    <nav aria-label={m.transactions_page_label({ page })} className="flex flex-wrap items-center justify-center gap-3 pt-4">
      {page > 1 && <Button variant="outline" nativeButton={false} render={<Link href={href(page - 1)} scroll={false} />}>{m.transactions_page_prev()}</Button>}
      <span className="text-sm text-muted-foreground" aria-live="polite">{m.transactions_page_label({ page })}</span>
      {hasMore && <Button variant="outline" nativeButton={false} render={<Link href={href(page + 1)} scroll={false} />}>{m.transactions_page_next()}</Button>}
    </nav>
  );
}
