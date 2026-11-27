import { expect, it, vi } from 'vitest';

const { accounts, categories } = vi.hoisted(() => ({
  accounts: vi.fn(async () => [{ id: 'cash', type: 'cash' }, { id: 'wallet', type: 'ewallet' }, { id: 'bank', type: 'bank' }]),
  categories: vi.fn(async () => [
    { id: 'plain', type: 'expense', withdrawal_fee: null },
    { id: 'income', type: 'income', withdrawal_fee: null },
    { id: 'fee', type: 'expense', withdrawal_fee: 3 },
  ]),
}));
vi.mock('@/features/transactions/queries', () => ({ listActiveAccounts: accounts, listCategoriesForSelect: categories }));
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));

import { listAtmFeeCategories, listWithdrawalBankOptions } from './actions';

it('reuses the shared account/category loaders and preserves withdrawal options', async () => {
  expect((await listWithdrawalBankOptions()).map((a) => a.id)).toEqual(['bank', 'wallet']);
  expect((await listAtmFeeCategories()).map((c) => c.id)).toEqual(['fee', 'plain']);
  expect(accounts).toHaveBeenCalledOnce();
  expect(categories).toHaveBeenCalledOnce();
  expect((await accounts()).map((a) => a.id)).toEqual(['cash', 'wallet', 'bank']);
});
