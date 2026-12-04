import type { User } from '@supabase/supabase-js';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

const { requestHeaders, currentCookies, auth, createServerClient } = vi.hoisted(() => ({
  requestHeaders: new Headers(), currentCookies: { values: [] as { name: string; value: string }[] },
  auth: { getUser: vi.fn() }, createServerClient: vi.fn(),
}));
vi.mock('next/headers', () => ({ headers: async () => requestHeaders, cookies: async () => ({ getAll: () => currentCookies.values }) }));
vi.mock('@supabase/ssr', () => ({ createServerClient }));
import { authCookieBinding, signRequestUser, REQUEST_USER_HEADER } from './request-user';
import { getUser } from './server';
const user = { id: 'verified-owner', email: 'owner@example.com' } as User;
beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'private-test-secret');
  requestHeaders.delete(REQUEST_USER_HEADER);
  requestHeaders.set('cookie', 'session=current');
  currentCookies.values = [{ name: 'sb-test-auth-token', value: 'current' }];
  createServerClient.mockReturnValue({ auth });
  auth.getUser.mockResolvedValue({ data: { user }, error: null });
});
afterEach(() => vi.unstubAllEnvs());

it('reuses this request’s Auth-server result without a second network verification', async () => {
  requestHeaders.set(REQUEST_USER_HEADER, signRequestUser(user, authCookieBinding(currentCookies.values))!);
  expect((await getUser()).data.user).toEqual(user);
  expect(createServerClient).not.toHaveBeenCalled();
});

it.each(['missing', 'forged', 'expired', 'other-session'])('falls back to Auth server for %s context', async (kind) => {
  if (kind !== 'missing') requestHeaders.set(REQUEST_USER_HEADER,
    kind === 'forged' ? 'forged.context' : signRequestUser(user,
      kind === 'other-session' ? 'session=someone-else' : authCookieBinding(currentCookies.values),
      kind === 'expired' ? Date.now() - 10000 : Date.now())!);
  auth.getUser.mockResolvedValueOnce({ data: { user: null }, error: { message: 'session revoked' } });
  expect((await getUser()).data.user).toBeNull();
  expect(auth.getUser).toHaveBeenCalledOnce();
});

it.each(['logout', 'refresh'])('does not reuse the original user after %s mutates request cookies', async (kind) => {
  requestHeaders.set(REQUEST_USER_HEADER, signRequestUser(user, authCookieBinding(currentCookies.values))!);
  currentCookies.values = kind === 'logout' ? [] : [{ name: 'sb-test-auth-token', value: 'refreshed' }];
  auth.getUser.mockResolvedValueOnce({ data: { user: null }, error: { message: 'session changed' } });
  expect((await getUser()).data.user).toBeNull();
  expect(auth.getUser).toHaveBeenCalledOnce();
});
