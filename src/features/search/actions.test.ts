import { beforeEach, expect, it, vi } from 'vitest';

const { queries, getUser, createClient } = vi.hoisted(() => {
  function query() {
    const result: Record<string, unknown> = { data: [], error: null };
    for (const method of ['select', 'eq', 'order', 'limit', 'ilike']) result[method] = vi.fn(() => result);
    return result;
  }
  const queries = { transactions: query(), accounts: query(), categories: query() };
  const getUser = vi.fn(async () => ({ data: { user: { id: 'owner' } as { id: string } | null } }));
  const createClient = vi.fn(async () => ({ from: vi.fn((table: keyof typeof queries) => queries[table]) }));
  return { queries, getUser, createClient };
});
vi.mock('@/lib/supabase/server', () => ({ createClient, getUser }));
vi.mock('@/lib/format', () => ({ getNumberLocale: () => 'vi-VN' }));
vi.mock('@/lib/i18n/locale-path', () => ({ getLocale: () => 'vi', buildLocalizedHref: (path: string, locale: string) => `/${locale}${path}` }));
vi.mock('@/paraglide/messages', () => ({ search_kind_txn: () => 'Transaction', categories_form_type_income: () => 'Income', categories_form_type_expense: () => 'Expense' }));
import { globalSearch } from './actions';

beforeEach(() => {
  vi.clearAllMocks();
  for (const query of Object.values(queries)) query.data = [];
  getUser.mockResolvedValue({ data: { user: { id: 'owner' } } });
});

it.each([false, true])('keeps account/category names for object or array joins (array: %s)', async (array) => {
  const relation = (name: string) => array ? [{ name }] : { name };
  queries.transactions.data = [{ id: 'txn', note: 'Old purchase', amount: 100, type: 'expense', occurred_at: '2025-02-13', account: relation('Bank'), category: relation('Food') }];
  queries.accounts.data = [{ id: 'bank-id', name: 'Bank', currency_code: 'VND', current_balance: 100 }];
  const results = await globalSearch('purchase');
  expect(results.transactions[0].subtitle).toBe('Bank · Food');
  const url = new URL(results.transactions[0].href, 'https://example.com');
  expect(url.pathname).toBe('/vi/transactions');
  expect(url.searchParams.get('month')).toBe('2025-02');
  expect(url.searchParams.get('q')).toBe('Old purchase');
  expect(results.accounts[0].href).toBe('/vi/accounts/bank-id');
});

it('uses literal searches and scopes every query to the signed-in owner', async () => {
  await globalSearch('50%_off, (sale)');
  for (const query of Object.values(queries)) {
    expect(query.eq).toHaveBeenCalledWith('user_id', 'owner');
    expect(query.ilike).toHaveBeenCalledWith(expect.any(String), '%50\\%\\_off, (sale)%');
  }
});

it('returns no results for anonymous or empty searches without querying tables', async () => {
  getUser.mockResolvedValueOnce({ data: { user: null } });
  expect((await globalSearch('Bank')).total).toBe(0);
  expect((await globalSearch('  ')).total).toBe(0);
  for (const query of Object.values(queries)) expect(query.select).not.toHaveBeenCalled();
});
