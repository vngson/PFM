import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';

const { createServerClient, supabase, cookieCallbacks } = vi.hoisted(() => ({
  createServerClient: vi.fn(),
  supabase: { auth: { getUser: vi.fn() } },
  cookieCallbacks: { current: null as null | { setAll: (cookies: { name: string; value: string; options: object }[]) => void } },
}));
vi.mock('@supabase/ssr', () => ({ createServerClient }));
import { updateSession } from './middleware';

describe('updateSession', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    createServerClient.mockImplementation((_url, _key, options) => {
      cookieCallbacks.current = options.cookies;
      return supabase;
    });
    supabase.auth.getUser.mockResolvedValue({ data: { user: { id: 'owner' } }, error: null });
  });

  it('authenticates once and returns the same verified user and client for profile checks', async () => {
    const session = await updateSession(new NextRequest('http://localhost/vi/accounts'));
    expect(supabase.auth.getUser).toHaveBeenCalledTimes(1);
    expect(session.user).toEqual({ id: 'owner' });
    expect(session.supabase).toBe(supabase);
  });

  it('keeps refreshed cookies on both the request and response', async () => {
    const request = new NextRequest('http://localhost/vi/accounts');
    supabase.auth.getUser.mockImplementationOnce(async () => {
      cookieCallbacks.current!.setAll([{ name: 'sb-test-auth-token', value: 'fresh', options: { httpOnly: true } }]);
      return { data: { user: { id: 'owner' } }, error: null };
    });
    const session = await updateSession(request);
    expect(request.cookies.get('sb-test-auth-token')?.value).toBe('fresh');
    expect(session.response.cookies.get('sb-test-auth-token')).toMatchObject({ value: 'fresh', httpOnly: true });
  });

  it('clears rejected refresh tokens without removing unrelated cookies', async () => {
    const request = new NextRequest('http://localhost/vi/accounts', {
      headers: { cookie: 'sb-test-auth-token=stale; preference=keep' },
    });
    supabase.auth.getUser.mockResolvedValueOnce({ data: { user: null }, error: { code: 'refresh_token_not_found' } });
    const session = await updateSession(request);
    expect(session.user).toBeNull();
    expect(request.cookies.has('sb-test-auth-token')).toBe(false);
    expect(request.cookies.get('preference')?.value).toBe('keep');
    expect(session.response.cookies.get('sb-test-auth-token')?.value).toBe('');
  });
});
