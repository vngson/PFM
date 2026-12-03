import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';

const { createServerClient, supabase, cookieCallbacks } = vi.hoisted(() => ({
  createServerClient: vi.fn(),
  supabase: { auth: { getUser: vi.fn(), getClaims: vi.fn() } },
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
    supabase.auth.getClaims.mockResolvedValue({ data: { claims: { sub: 'owner' } }, error: null });
  });

  it('uses verified claims without a second Auth-server call and retains the client for profile checks', async () => {
    const session = await updateSession(new NextRequest('http://localhost/vi/accounts'));
    expect(supabase.auth.getClaims).toHaveBeenCalledTimes(1);
    expect(supabase.auth.getUser).not.toHaveBeenCalled();
    expect(session.user).toEqual({ id: 'owner' });
    expect(session.supabase).toBe(supabase);
  });

  it('keeps refreshed cookies on both the request and response', async () => {
    const request = new NextRequest('http://localhost/vi/accounts');
    supabase.auth.getClaims.mockImplementationOnce(async () => {
      cookieCallbacks.current!.setAll([{ name: 'sb-test-auth-token', value: 'fresh', options: { httpOnly: true } }]);
      return { data: { claims: { sub: 'owner' } }, error: null };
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
    supabase.auth.getClaims.mockResolvedValueOnce({ data: null, error: { code: 'refresh_token_not_found' } });
    const session = await updateSession(request);
    expect(session.user).toBeNull();
    expect(request.cookies.has('sb-test-auth-token')).toBe(false);
    expect(request.cookies.get('preference')?.value).toBe('keep');
    expect(session.response.cookies.get('sb-test-auth-token')?.value).toBe('');
  });

  it('never trusts a subject returned alongside failed JWT verification', async () => {
    supabase.auth.getClaims.mockResolvedValueOnce({ data: { claims: { sub: 'attacker' } }, error: { code: 'bad_jwt' } });
    supabase.auth.getUser.mockResolvedValueOnce({ data: { user: null }, error: { code: 'bad_jwt' } });
    const session = await updateSession(new NextRequest('http://localhost/vi/accounts'));
    expect(session.user).toBeNull();
    expect(supabase.auth.getUser).toHaveBeenCalledOnce();
  });

  it('falls back to authoritative verification when JWKS is unavailable', async () => {
    supabase.auth.getClaims.mockResolvedValueOnce({ data: null, error: { message: 'JWKS unavailable' } });
    const session = await updateSession(new NextRequest('http://localhost/vi/accounts'));
    expect(session.user).toEqual({ id: 'owner' });
    expect(supabase.auth.getUser).toHaveBeenCalledOnce();
  });

  it('does not treat missing claims or a rejected session as authenticated', async () => {
    supabase.auth.getClaims.mockResolvedValueOnce({ data: { claims: {} }, error: null });
    supabase.auth.getUser.mockResolvedValueOnce({ data: { user: null }, error: null });
    const session = await updateSession(new NextRequest('http://localhost/vi/accounts'));
    expect(session.user).toBeNull();
  });

  it('starts Auth-server verification before claims finish and reuses it for the fallback', async () => {
    let release!: () => void;
    supabase.auth.getClaims.mockImplementationOnce(async () => {
      await new Promise<void>((resolve) => { release = resolve; });
      return { data: null, error: { message: 'JWKS unavailable' } };
    });
    const pending = updateSession(new NextRequest('http://localhost/vi/accounts'), true);
    expect(supabase.auth.getUser).toHaveBeenCalledOnce();
    release();
    const session = await pending;
    expect((await session.verifiedUser)?.data.user?.id).toBe('owner');
    expect(supabase.auth.getUser).toHaveBeenCalledOnce();
  });

  it('retains cookies refreshed after claims return while verification is still running', async () => {
    let release!: () => void;
    supabase.auth.getUser.mockImplementationOnce(async () => {
      await new Promise<void>((resolve) => { release = resolve; });
      cookieCallbacks.current!.setAll([{ name: 'sb-test-auth-token', value: 'latest', options: { httpOnly: true } }]);
      return { data: { user: { id: 'owner' } }, error: null };
    });
    const session = await updateSession(new NextRequest('http://localhost/vi/accounts'), true);
    release();
    await session.verifiedUser;
    expect(session.response.cookies.get('sb-test-auth-token')?.value).toBe('latest');
  });
});
