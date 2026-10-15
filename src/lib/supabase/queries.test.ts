import { beforeEach, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({
  user: 'alice' as string | null,
  error: null as { message: string } | null,
  calls: [] as { table: string; owner: string | null }[],
}));

vi.mock('./server', () => ({
  getRequestUser: async () => state.user ? { id: state.user } : null,
  createClient: async () => ({
    from: (table: string) => {
      const call = { table, owner: null as string | null };
      state.calls.push(call);
      const result = () => ({ data: [{ id: `${call.owner}-${table}` }], error: state.error });
      const query = {
        select: () => query,
        eq: (key: string, value: string) => { if (key === 'user_id') call.owner = value; return query; },
        order: () => query,
        gte: () => query,
        lte: () => query,
        range: async () => result(),
        then: (resolve: (value: ReturnType<typeof result>) => unknown) => resolve(result()),
      };
      return query;
    },
  }),
}));

import { getAccountRows, getCategoryRows, getMonthTransactions } from './queries';

beforeEach(() => { state.user = 'alice'; state.error = null; state.calls = []; });

it('scopes every shared query to the authenticated user', async () => {
  await Promise.all([getAccountRows(), getCategoryRows(), getMonthTransactions('2026-10')]);
  expect(state.calls).toEqual([
    { table: 'accounts', owner: 'alice' },
    { table: 'categories', owner: 'alice' },
    { table: 'transactions', owner: 'alice' },
  ]);
  state.user = 'bob';
  expect(await getAccountRows()).toEqual([{ id: 'bob-accounts' }]);
});

it('never reads financial tables without authentication', async () => {
  state.user = null;
  for (const query of [getAccountRows, getCategoryRows, () => getMonthTransactions('2026-10')]) {
    await expect(query()).rejects.toThrow('Unauthorized');
  }
  expect(state.calls).toEqual([]);
});

it('propagates database errors and avoids querying invalid months', async () => {
  state.error = { message: 'Database unavailable' };
  await expect(getAccountRows()).rejects.toThrow('Database unavailable');
  await expect(getCategoryRows()).rejects.toThrow('Database unavailable');
  state.calls = [];
  expect(await getMonthTransactions('2026-13')).toEqual([]);
  expect(state.calls).toEqual([]);
});
