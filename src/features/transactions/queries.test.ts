import { expect, it, vi } from 'vitest';
const { accounts, categories } = vi.hoisted(() => ({
  accounts: vi.fn(async () => [{ id: 'active', is_archived: false }, { id: 'archived', is_archived: true }]),
  categories: vi.fn(async () => [{ id: 'fee', withdrawal_fee: 3 }]),
}));
vi.mock('@/lib/supabase/queries', () => ({ getAccountRows: accounts, getCategoryRows: categories }));
import { listActiveAccounts, listCategoriesForSelect } from './queries';

it('uses shared loaders, excludes archived accounts, and preserves fee metadata', async () => {
  expect(await listActiveAccounts()).toEqual([{ id: 'active', is_archived: false }]);
  expect(await listCategoriesForSelect()).toEqual([{ id: 'fee', withdrawal_fee: 3 }]);
  expect(listCategoriesForSelect).toBe(categories);
  expect(accounts).toHaveBeenCalledOnce();
});
