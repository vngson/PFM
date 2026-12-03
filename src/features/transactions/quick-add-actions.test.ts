import { beforeEach, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({ owner: 'alice' as string | null, error: null as { message: string } | null, reads: [] as { table: string; owner?: string }[] }));
vi.mock('@/lib/supabase/server', () => ({
  getRequestUser: async () => state.owner ? { id: state.owner } : null,
  createClient: async () => ({ from: (table: string) => {
    const read = { table, owner: undefined as string | undefined };
    state.reads.push(read);
    const query = {
      data: [{ id: state.owner + '-' + table, is_archived: false }], error: state.error,
      select: () => query, order: () => query,
      eq: (key: string, value: string) => { if (key === 'user_id') read.owner = value; return query; },
    };
    return query;
  } }),
}));
import { getQuickAddOptions } from './quick-add-actions';

beforeEach(() => { state.owner = 'alice'; state.error = null; state.reads = []; });

it('loads current, owner-scoped options again for each request without sharing another user’s data', async () => {
  expect((await getQuickAddOptions()).accounts[0].id).toBe('alice-accounts');
  state.owner = 'bob';
  expect((await getQuickAddOptions()).accounts[0].id).toBe('bob-accounts');
  expect(state.reads).toEqual([
    { table: 'accounts', owner: 'alice' }, { table: 'categories', owner: 'alice' },
    { table: 'accounts', owner: 'bob' }, { table: 'categories', owner: 'bob' },
  ]);
});

it('rejects unauthenticated option requests before querying financial data', async () => {
  state.owner = null;
  await expect(getQuickAddOptions()).rejects.toThrow('Unauthorized');
  expect(state.reads).toEqual([]);
});

it('propagates a failed read so the dialog can offer retry rather than showing empty options', async () => {
  state.error = { message: 'Connection unavailable' };
  await expect(getQuickAddOptions()).rejects.toThrow('Connection unavailable');
});
