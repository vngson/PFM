import { afterEach, beforeEach, expect, it, vi } from 'vitest';

const { client, eq, update, redirect } = vi.hoisted(() => {
  const eq = vi.fn();
  const update = vi.fn(() => ({ eq }));
  return {
    eq, update,
    client: { from: vi.fn(() => ({ update })), auth: { getUser: vi.fn(), signOut: vi.fn() } },
    redirect: vi.fn((path: string) => { throw new Error(path); }),
  };
});
vi.mock('@/lib/supabase/server', () => ({ createClient: async () => client }));
vi.mock('next/navigation', () => ({ redirect }));
vi.mock('@/lib/i18n/locale-path', () => ({ getLocale: () => 'vi', buildLocalizedHref: (path: string) => '/vi' + path }));
vi.mock('@/paraglide/messages', () => ({ common_unauthorized: () => 'Unauthorized', account_deleted_restore_failed: () => 'Save failed' }));
import { requestAccountDeletion, restoreAccount } from './account-actions';

beforeEach(() => {
  vi.clearAllMocks();
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-12-03T12:00:00Z'));
  client.auth.getUser.mockResolvedValue({ data: { user: { id: 'owner' } } });
  client.auth.signOut.mockResolvedValue({ error: null });
  eq.mockResolvedValue({ error: null });
});
afterEach(() => vi.useRealTimers());

it('marks only the authenticated profile for deletion with the existing 30-day grace period', async () => {
  await expect(requestAccountDeletion()).rejects.toThrow('/vi/login');
  expect(client.from).toHaveBeenCalledWith('profiles');
  expect(update).toHaveBeenCalledWith({ deleted_at: '2026-12-03T12:00:00.000Z', scheduled_purge_at: '2027-01-02T12:00:00.000Z' });
  expect(eq).toHaveBeenCalledWith('id', 'owner');
  expect(client.auth.signOut).toHaveBeenCalledOnce();
});

it('restores only the authenticated profile and returns to the localized dashboard', async () => {
  await expect(restoreAccount()).rejects.toThrow('/vi/dashboard');
  expect(update).toHaveBeenCalledWith({ deleted_at: null, scheduled_purge_at: null });
  expect(eq).toHaveBeenCalledWith('id', 'owner');
  expect(client.auth.signOut).not.toHaveBeenCalled();
});

it.each([requestAccountDeletion, restoreAccount])('rejects an unauthenticated request without updating profiles', async (action) => {
  client.auth.getUser.mockResolvedValueOnce({ data: { user: null } });
  expect(await action()).toEqual({ error: 'Unauthorized' });
  expect(update).not.toHaveBeenCalled();
  expect(redirect).not.toHaveBeenCalled();
});

it.each([requestAccountDeletion, restoreAccount])('returns database failure without signing out or redirecting', async (action) => {
  const log = vi.spyOn(console, 'error').mockImplementation(() => {});
  try {
    eq.mockResolvedValueOnce({ error: { message: 'write rejected' } });
    expect(await action()).toEqual({ error: 'Save failed' });
    expect(client.auth.signOut).not.toHaveBeenCalled();
    expect(redirect).not.toHaveBeenCalled();
  } finally { log.mockRestore(); }
});
