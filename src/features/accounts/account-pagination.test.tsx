import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it, vi } from 'vitest';
const { listTransactions } = vi.hoisted(() => ({ listTransactions: vi.fn(async () => ({ rows: [], hasMore: true })) }));
vi.mock('@/lib/i18n/server-locale', () => ({ getServerLocale: async () => 'en' }));
vi.mock('@/features/accounts/actions', () => ({ getAccountById: async () => ({ id: 'account' }) }));
vi.mock('@/features/transactions/actions', () => ({ listTransactions }));
vi.mock('@/features/accounts/account-detail-view', () => ({ AccountDetailView: (props: { nextHref?: string }) => createElement('a', { href: props.nextHref }, 'More') }));
import AccountPage from '@/app/[locale]/(protected)/accounts/[id]/page';
it('advances by rows rather than dropping the rest of the last transaction day', async () => {
  for (const offset of [0, 20, 40]) {
    const html = renderToStaticMarkup(await AccountPage({ params: Promise.resolve({ id: 'account' }), searchParams: Promise.resolve({ offset: String(offset) }) }));
    expect(listTransactions).toHaveBeenLastCalledWith({ account_id: 'account', before: undefined, offset, limit: 20 });
    expect(html).toContain(`href="?offset=${offset + 20}"`);
  }
});
it('preserves the date boundary when opening legacy history links', async () => {
  const html = renderToStaticMarkup(await AccountPage({ params: Promise.resolve({ id: 'account' }), searchParams: Promise.resolve({ before: '2026-12-03', offset: '20' }) }));
  expect(html).toContain('?before=2026-12-03&amp;offset=40');
});
