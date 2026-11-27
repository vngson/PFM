import { describe, expect, it, vi } from 'vitest';

const { query } = vi.hoisted(() => {
  const query: Record<string, ReturnType<typeof vi.fn> | unknown> = {};
  for (const method of ['select', 'eq', 'order']) query[method] = vi.fn().mockReturnValue(query);
  return { query };
});
vi.mock('@/lib/supabase/server', () => ({ createClient: async () => ({
  auth: { getUser: async () => ({ data: { user: { id: 'owner' } } }) },
  from: () => query,
}) }));
import { exportTransactionsCSV } from './actions';
import * as m from '@/paraglide/messages';

describe('operation CSV export', () => {
  it('preserves grouping metadata and both supported joined-relation shapes', async () => {
    Object.assign(query, { error: null, data: [
      { occurred_at: '2026-11-27', type: 'expense', amount: 100, note: 'Transfer', operation_id: 'group-one', operation_kind: 'transfer', operation_role: 'movement', account: { name: 'Bank A', currency_code: 'VND' }, category: null },
      { occurred_at: '2026-11-27', type: 'expense', amount: 3, note: 'Fee', operation_id: 'group-one', operation_kind: 'transfer', operation_role: 'fee', account: [{ name: 'Bank A', currency_code: 'VND' }], category: [{ name: 'Bank fees' }] },
    ] });
    const result = await exportTransactionsCSV();
    expect(result.content).toContain(m.csv_txn_col_operation());
    expect(result.content).toContain('group-one');
    expect(result.content).toContain('movement');
    expect(result.content).toContain('fee');
    expect(result.content).toContain('Bank A');
    expect(result.content).toContain('Bank fees');
    expect(query.eq).toHaveBeenCalledWith('user_id', 'owner');
  });
});
