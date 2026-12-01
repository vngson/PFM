import { expect, it, vi } from 'vitest';

const { getAccountRows } = vi.hoisted(() => ({ getAccountRows: vi.fn() }));
vi.mock('@/lib/supabase/queries', () => ({ getAccountRows }));
import { getAccountBalances } from './chart-actions';

it('uses the request-scoped account loader shared by layout, stats and charts', async () => {
  const rows = [{ id: 'bank', current_balance: 49405000, is_archived: false }];
  getAccountRows.mockResolvedValue(rows);
  expect(await getAccountBalances()).toBe(rows);
  expect(getAccountRows).toHaveBeenCalledOnce();
});
