import { beforeEach, expect, it, vi } from 'vitest';
const { query } = vi.hoisted(() => {
  const query: Record<string, ReturnType<typeof vi.fn> | null> = { error: null };
  for (const method of ['select', 'eq', 'update', 'insert']) query[method] = vi.fn().mockReturnValue(query);
  query.single = vi.fn(async () => ({ data: { user_id: 'owner' }, error: null }));
  return { query };
});
vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => ({ from: () => query }),
  getUser: async () => ({ data: { user: { id: 'owner' } } }),
}));
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));
import { archiveAccount, createAccount, updateAccount } from './actions';

const form = () => {
  const data = new FormData();
  for (const [key, value] of Object.entries({ name: 'Updated', type: 'bank', currency_code: 'USD', color: '#123456' })) data.set(key, value);
  return data;
};
beforeEach(() => vi.clearAllMocks());
it('updates account metadata without requiring or changing opening/current balances', async () => {
  const data = form();
  data.set('initial_balance', '99999');
  expect(await updateAccount('account', null, form())).toBeNull();
  expect(await updateAccount('account', null, data)).toBeNull();
  expect(query.update).toHaveBeenCalledWith({ name: 'Updated', type: 'bank', currency_code: 'USD', color: '#123456', icon_name: null });
  expect(query.eq).toHaveBeenCalledWith('user_id', 'owner');
});
it('still requires a finite opening balance when creating an account', async () => {
  for (const value of ['', 'Infinity', '1e309', '-1']) {
    const data = form(); data.set('initial_balance', value);
    expect((await createAccount(null, data))?.fieldErrors?.initial_balance).toBeDefined();
  }
  expect(query.insert).not.toHaveBeenCalled();
});

it('archives an owned account without throwing a redirect into the error handler', async () => {
  await expect(archiveAccount('account')).resolves.toBeUndefined();
  expect(query.update).toHaveBeenCalledWith({ is_archived: true });
  expect(query.eq).toHaveBeenCalledWith('user_id', 'owner');
});
