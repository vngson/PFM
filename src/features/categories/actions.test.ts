import { beforeEach, describe, expect, it, vi } from 'vitest';

const { query, from, getUser } = vi.hoisted(() => {
  const query: Record<string, ReturnType<typeof vi.fn>> = {};
  for (const method of ['select', 'eq', 'order']) query[method] = vi.fn().mockReturnValue(query);
  return { query, from: vi.fn().mockReturnValue(query), getUser: vi.fn() };
});
vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => ({ from }), getUser,
}));
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));
vi.mock('@/paraglide/messages', () => ({ common_unauthorized: () => 'Unauthorized' }));
import { listCategories } from './actions';

describe('listCategories usage counts', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getUser.mockResolvedValue({ data: { user: { id: 'owner' } } });
    Object.assign(query, { data: [], error: null });
  });

  it('loads categories and all usage counts in one owner-scoped query', async () => {
    Object.assign(query, { data: [
      { id: 'used', name: 'Food', transactions: [{ count: 1501 }], budgets: [{ count: 2 }], recurring_transactions: [{ count: 3 }] },
      { id: 'unused', name: 'Other', transactions: [], budgets: [{ count: 0 }], recurring_transactions: [] },
    ] });
    expect(await listCategories()).toEqual([
      { id: 'used', name: 'Food', usage: { txn: 1501, budget: 2, recurring: 3 } },
      { id: 'unused', name: 'Other', usage: { txn: 0, budget: 0, recurring: 0 } },
    ]);
    expect(from).toHaveBeenCalledTimes(1);
    expect(from).toHaveBeenCalledWith('categories');
    expect(query.select).toHaveBeenCalledWith('*, transactions(count), budgets(count), recurring_transactions(count)');
    expect(query.eq).toHaveBeenCalledWith('user_id', 'owner');
  });

  it('fails on query errors instead of treating failed counts as zero', async () => {
    Object.assign(query, { error: { message: 'Failed to count' } });
    await expect(listCategories()).rejects.toThrow('Failed to count');
  });

  it('rejects unauthenticated reads before querying categories', async () => {
    getUser.mockResolvedValueOnce({ data: { user: null } });
    await expect(listCategories()).rejects.toThrow('Unauthorized');
    expect(from).not.toHaveBeenCalled();
  });
});
