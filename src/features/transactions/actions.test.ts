import { beforeEach, expect, it, vi } from 'vitest';
import type { TransactionListResult } from './actions';

const store = vi.hoisted(() => ({ rows: [] as TransactionListResult['rows'] }));
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));
vi.mock('@/lib/supabase/server', () => ({
  getRequestUser: async () => ({ id: 'owner' }),
  createClient: async () => ({
    auth: { getUser: async () => ({ data: { user: { id: 'owner' } } }) },
    from: () => {
      let rows = [...store.rows];
      const query = {
        select: () => query,
        eq: (key: string, value: string) => {
          rows = rows.filter((row) => row[key as keyof typeof row] === value);
          return query;
        },
        in: (key: string, values: string[]) => {
          rows = rows.filter((row) => values.includes(String(row[key as keyof typeof row])));
          return query;
        },
        gte: (_key: string, value: string) => {
          rows = rows.filter((row) => row.occurred_at >= value);
          return query;
        },
        lte: (_key: string, value: string) => {
          rows = rows.filter((row) => row.occurred_at <= value);
          return query;
        },
        order: () => query,
        range: async (from: number, to: number) => ({
          data: rows.slice(from, to + 1), count: rows.length, error: null,
        }),
      };
      return query;
    },
  }),
}));

import { getMonthSummary, listTransactions } from './actions';

beforeEach(() => {
  const base = {
    user_id: 'owner', account_id: 'bank', category_id: null,
    occurred_at: '2026-10-01', created_at: '2026-10-01T00:00:00Z', updated_at: '',
    receipt_url: null, account: { id: 'bank', name: 'Bank', currency_code: 'VND', color: null, icon_name: null },
  };
  store.rows = Array.from({ length: 53 }, (_, id) => ({
    ...base, id: String(id), type: 'expense', amount: 10, note: 'Food', category: null,
  }));
  store.rows.push(
    { ...base, id: 'out', type: 'expense', amount: 1000, note: 'Chuyển tiền', category: null },
    { ...base, id: 'in', type: 'income', amount: 1000, note: 'Chuyển tiền', category: null },
    { ...base, id: 'atm', type: 'expense', amount: 2000, note: '', category: { id: 'atm', name: 'Rút tiền ATM', icon_name: '', color: '', type: 'expense' } },
    { ...base, id: 'cash', type: 'income', amount: 2000, note: 'Rút tiền mặt 2.000', category: null },
    { ...base, id: 'fee', type: 'expense', amount: 3, note: 'Phí ATM 3', category: { id: 'fee', name: 'Phí ATM', icon_name: '', color: '', type: 'expense' } },
    { ...base, id: 'salary', type: 'income', amount: 10000, note: 'Salary', category: null },
    { ...base, user_id: 'someone-else', id: 'other', type: 'income', amount: 99999, note: '', category: null },
  );
});

it('paginates transactions on the same date without losing rows', async () => {
  const first = await listTransactions({ month: '2026-10', page: 1, limit: 50 });
  const second = await listTransactions({ month: '2026-10', page: 2, limit: 50 });
  expect(first.totalCount).toBe(59);
  expect(second.pageCount).toBe(2);
  expect(new Set([...first.rows, ...second.rows].map((row) => row.id)).size).toBe(59);
  expect((await listTransactions({ month: '2026-10', page: 999, limit: 50 })).page).toBe(2);
});

it('filters transfers separately before counting and clamping pages', async () => {
  const income = await listTransactions({ month: '2026-10', type: 'income' });
  expect(income.rows.map((row) => row.id)).toEqual(['salary']);
  const internal = await listTransactions({ month: '2026-10', type: 'transfer', page: 99 });
  expect(internal.rows.map((row) => row.id)).toEqual(['out', 'in', 'atm', 'cash']);
  expect(internal.page).toBe(1);
  const expense = await listTransactions({ month: '2026-10', type: 'expense', page: 2, limit: 50 });
  expect(expense.totalCount).toBe(54);
  expect(expense.rows.at(-1)?.id).toBe('fee');
});

it('keeps ATM fees in monthly spending, excluding the transferred principal on both sides', async () => {
  const summary = await getMonthSummary('2026-10');
  expect(summary).toMatchObject({ income: 10000, expense: 533, net: 9467 });
});
