import { beforeEach, expect, it, vi } from 'vitest';

const { getUser, options, accounts, categories, redirect } = vi.hoisted(() => ({
  getUser: vi.fn(), options: vi.fn(), accounts: vi.fn(), categories: vi.fn(),
  redirect: vi.fn((href: string) => { throw new Error('redirect:' + href); }),
}));
vi.mock('@/lib/supabase/server', () => ({ getUser }));
vi.mock('next/navigation', () => ({ redirect }));
vi.mock('@/features/transactions/queries', () => ({ listActiveAccounts: accounts, listCategoriesForSelect: categories }));
vi.mock('@/features/transactions/quick-add-actions', () => ({ getQuickAddOptions: options }));
vi.mock('@/features/transactions/quick-add-dialog', () => ({ QuickAddDialog: () => null }));
vi.mock('@/components/branding/user-avatar', () => ({ UserAvatar: () => null }));
vi.mock('@/features/search/search-trigger', () => ({ SearchTrigger: () => null }));
import ProtectedLayout from '@/app/[locale]/(protected)/layout';

beforeEach(() => {
  vi.clearAllMocks();
  getUser.mockResolvedValue({ data: { user: { id: 'owner', email: 'owner@example.com' } } });
  for (const loader of [options, accounts, categories]) loader.mockImplementation(() => { throw new Error('Must not block layout'); });
});

it('returns the authenticated shell without starting any quick-add option reads', async () => {
  const layout = await ProtectedLayout({ children: 'page', params: Promise.resolve({ locale: 'vi' }) });
  expect(layout.props.userId).toBe('owner');
  expect(getUser).toHaveBeenCalledOnce();
  for (const loader of [options, accounts, categories]) expect(loader).not.toHaveBeenCalled();
});

it('still rejects a session denied by the Auth server before rendering the protected shell', async () => {
  getUser.mockResolvedValueOnce({ data: { user: null } });
  await expect(ProtectedLayout({ children: 'page', params: Promise.resolve({ locale: 'vi' }) })).rejects.toThrow('redirect:/vi/login');
  expect(redirect).toHaveBeenCalledWith('/vi/login');
  expect(options).not.toHaveBeenCalled();
});
