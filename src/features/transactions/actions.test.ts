import { beforeEach, describe, expect, it, vi } from 'vitest';

const { query, createClient, rpc } = vi.hoisted(() => {
  const query: Record<string, ReturnType<typeof vi.fn>> = {};
  for (const method of ['select', 'eq', 'order', 'range', 'gte', 'lte', 'lt', 'ilike', 'or', 'neq', 'is']) {
    query[method] = vi.fn().mockReturnValue(query);
  }
  const rpc = vi.fn().mockReturnValue(query);
  const createClient = vi.fn(async () => ({
    auth: { getUser: async () => ({ data: { user: { id: 'owner' } } }) },
    from: vi.fn().mockReturnValue(query), rpc,
  }));
  return { query, createClient, rpc };
});
vi.mock('@/lib/supabase/server', () => ({
  createClient,
  getUser: async () => ({ data: { user: { id: 'owner' } } }),
}));
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));
vi.mock('@/paraglide/messages', () => ({}));

import { getMonthSummary, listTransactions } from './actions';

describe('listTransactions', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    Object.assign(query, { data: [], error: null });
  });

  it('applies all filters in the authenticated query before pagination', async () => {
    await listTransactions({ month: '2026-11', account_id: 'account', category_id: 'category',
      type: 'expense', currency: 'USD', start: '2026-01-01', end: '2026-12-31',
      min: 0, max: 100, q: '50%_off', offset: 50, limit: 50 });
    expect(query.eq.mock.calls).toEqual([
      ['user_id', 'owner'], ['account.currency_code', 'USD'], ['account_id', 'account'],
      ['category_id', 'category'], ['type', 'expense'],
    ]);
    expect(query.gte.mock.calls).toEqual([['occurred_at', '2026-01-01'], ['amount', 0]]);
    expect(query.lte.mock.calls).toEqual([['occurred_at', '2026-12-31'], ['amount', 100]]);
    expect(query.select.mock.calls[0][0]).toContain('account:accounts!inner(');
    expect(query.ilike).toHaveBeenCalledWith('note', '%50\\%\\_off%');
    expect(query.range).toHaveBeenCalledWith(50, 100);
    expect(query.order).toHaveBeenCalledWith('id', { ascending: false });
  });

  it('uses the full selected month when no date range is supplied', async () => {
    await listTransactions({ month: '2024-02' });
    expect(query.gte).toHaveBeenCalledWith('occurred_at', '2024-02-01');
    expect(query.lte).toHaveBeenCalledWith('occurred_at', '2024-02-29');
    expect(query.range).toHaveBeenCalledWith(0, 50);
  });

  it('returns one page and detects additional matches', async () => {
    Object.assign(query, { data: [{ id: '1' }, { id: '2' }, { id: '3' }] });
    expect(await listTransactions({ limit: 2 })).toEqual({ rows: [{ id: '1' }, { id: '2' }], hasMore: true });
  });

  it('propagates database errors', async () => {
    Object.assign(query, { error: { message: 'Database unavailable' } });
    await expect(listTransactions()).rejects.toThrow('Database unavailable');
  });
  it('excludes internal movements from actual cash flow filters and monthly reports', async () => {
    await listTransactions({ scope: 'actual', category_id: 'none' });
    expect(query.or).toHaveBeenCalledWith('operation_role.is.null,operation_role.eq.fee');
    expect(query.neq).toHaveBeenCalledWith('type', 'transfer');
    expect(query.is).toHaveBeenCalledWith('category_id', null);
    vi.clearAllMocks();
    await getMonthSummary('2026-08');
    expect(rpc).toHaveBeenCalledWith('get_month_totals', { p_month: '2026-08-01' });
  });

  it('can search only internal postings', async () => {
    await listTransactions({ scope: 'internal' });
    expect(query.eq).toHaveBeenCalledWith('operation_role', 'movement');
  });

  it('filters transfers before pagination using movement metadata and legacy transfer type', async () => {
    await listTransactions({ type: 'transfer', month: '2026-12', limit: 2 });
    expect(query.or).toHaveBeenCalledWith('type.eq.transfer,operation_role.eq.movement');
    expect(query.eq).not.toHaveBeenCalledWith('type', 'transfer');
    expect(query.eq).toHaveBeenCalledWith('user_id', 'owner');
    expect(query.range).toHaveBeenCalledWith(0, 2);
  });

});
