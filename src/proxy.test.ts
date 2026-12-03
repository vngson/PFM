import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { User } from '@supabase/supabase-js';
import { unstable_doesMiddlewareMatch } from 'next/experimental/testing/server';
import { NextRequest, NextResponse } from 'next/server';

const { updateSession } = vi.hoisted(() => ({ updateSession: vi.fn() }));
vi.mock('@/lib/supabase/middleware', () => ({ updateSession }));
vi.mock('@/paraglide/server', () => ({
  paraglideMiddleware: async (_request: unknown, resolve: () => unknown) => resolve(),
}));
vi.mock('@/paraglide/runtime', () => ({ locales: ['vi', 'en'] }));

import { proxy, config } from './proxy';
import { authCookieBinding, readRequestUser, REQUEST_USER_HEADER } from '@/lib/supabase/request-user';

describe('proxy session cookies', () => {
  beforeEach(() => vi.clearAllMocks());

  it('forwards refreshed cookies to the current page and browser', async () => {
    const request = new NextRequest('http://localhost:3456/vi/login', {
      headers: { cookie: 'sb-test-auth-token=old; preference=keep' },
    });
    updateSession.mockImplementationOnce(async (req: NextRequest) => {
      req.cookies.set('sb-test-auth-token', 'new');
      const response = NextResponse.next({ request: req });
      response.cookies.set('sb-test-auth-token', 'new', { httpOnly: true });
      return { response, user: null, supabase: {} };
    });

    const response = await proxy(request);
    expect(response.headers.get('x-middleware-request-cookie')).toContain('sb-test-auth-token=new');
    expect(response.headers.get('x-middleware-request-cookie')).toContain('preference=keep');
    expect(response.headers.get('x-middleware-request-x-paraglide-locale')).toBe('vi');
    expect(response.headers.get('set-cookie')).toContain('sb-test-auth-token=new; Path=/; HttpOnly');
  });

  it('does not forward an auth cookie removed during refresh', async () => {
    const request = new NextRequest('http://localhost:3456/en/login', {
      headers: { cookie: 'sb-test-auth-token=stale; preference=keep' },
    });
    updateSession.mockImplementationOnce(async (req: NextRequest) => {
      req.cookies.delete('sb-test-auth-token');
      const response = NextResponse.next({ request: req });
      response.cookies.delete('sb-test-auth-token');
      return { response, user: null, supabase: {} };
    });

    const response = await proxy(request);
    expect(response.headers.get('x-middleware-request-cookie')).not.toContain('sb-test-auth-token');
    expect(response.headers.get('x-middleware-request-cookie')).toContain('preference=keep');
    expect(response.headers.get('set-cookie')).toContain('sb-test-auth-token=;');
  });
  it('checks the profile using the already authenticated middleware client', async () => {
    const request = new NextRequest('http://localhost:3456/vi/accounts');
    const single = vi.fn().mockResolvedValue({ data: { deleted_at: null } });
    const eq = vi.fn().mockReturnValue({ single });
    const select = vi.fn().mockReturnValue({ eq });
    const from = vi.fn().mockReturnValue({ select });
    const secondAuth = vi.fn();
    updateSession.mockResolvedValueOnce({
      response: NextResponse.next({ request }), user: { id: 'owner' },
      supabase: { from, auth: { getUser: secondAuth } },
    });
    await proxy(request);
    expect(from).toHaveBeenCalledWith('profiles');
    expect(eq).toHaveBeenCalledWith('id', 'owner');
    expect(secondAuth).not.toHaveBeenCalled();
  });

  it('preserves refreshed session cookies when redirecting a deleted account', async () => {
    const request = new NextRequest('http://localhost:3456/vi/accounts');
    const response = NextResponse.next({ request });
    response.cookies.set('sb-test-auth-token', 'fresh', { httpOnly: true });
    const single = vi.fn().mockResolvedValue({ data: { deleted_at: '2026-11-01' } });
    const supabase = { from: () => ({ select: () => ({ eq: () => ({ single }) }) }) };
    updateSession.mockResolvedValueOnce({ response, supabase, user: { id: 'owner' } });
    const result = await proxy(request);
    expect(result.status).toBe(307);
    expect(result.headers.get('location')).toBe('http://localhost:3456/vi/account-deleted');
    expect(result.headers.get('set-cookie')).toContain('sb-test-auth-token=fresh; Path=/; HttpOnly');
  });

});

describe('request-local Auth verification', () => {
  const owner = { id: 'owner', email: 'owner@example.com' } as User;
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'private-test-secret');
  });
  afterEach(() => vi.unstubAllEnvs());

  it('starts the profile read while Auth is pending and signs only its completed server result', async () => {
    let release!: (value: unknown) => void;
    const verifiedUser = new Promise(resolve => { release = resolve; });
    const single = vi.fn().mockResolvedValue({ data: { deleted_at: null } });
    const request = new NextRequest('http://localhost/vi/accounts', { headers: { cookie: 'session=current' } });
    updateSession.mockResolvedValueOnce({ user: owner, verifiedUser, response: NextResponse.next(),
      supabase: { from: () => ({ select: () => ({ eq: () => ({ single }) }) }) } });
    let finished = false;
    const pending = proxy(request).then(response => { finished = true; return response; });
    await vi.waitFor(() => expect(single).toHaveBeenCalledOnce());
    expect(finished).toBe(false);
    release({ data: { user: owner }, error: null });
    const response = await pending;
    expect(updateSession).toHaveBeenCalledWith(request, true);
    const context = response.headers.get('x-middleware-request-' + REQUEST_USER_HEADER);
    expect(readRequestUser(context, authCookieBinding(request.cookies.getAll()))).toEqual(owner);
  });

  it('strips browser-provided identity headers even for an unauthenticated request', async () => {
    const request = new NextRequest('http://localhost/vi/accounts', { headers: { [REQUEST_USER_HEADER]: 'forged.context' } });
    updateSession.mockResolvedValueOnce({ user: null, verifiedUser: null, response: NextResponse.next(), supabase: {} });
    const response = await proxy(request);
    expect(request.headers.has(REQUEST_USER_HEADER)).toBe(false);
    expect(response.headers.get('x-middleware-request-' + REQUEST_USER_HEADER)).toBeNull();
  });

  it('does not sign claims when the Auth server rejects a revoked session', async () => {
    updateSession.mockResolvedValueOnce({ user: owner, response: NextResponse.next(),
      verifiedUser: Promise.resolve({ data: { user: null }, error: { message: 'revoked' } }),
      supabase: { from: () => ({ select: () => ({ eq: () => ({ single: async () => ({ data: null }) }) }) }) } });
    const response = await proxy(new NextRequest('http://localhost/vi/accounts'));
    expect(response.headers.get('x-middleware-request-' + REQUEST_USER_HEADER)).toBeNull();
  });

  it('binds the snapshot to refreshed cookies and replaces an incoming forged header', async () => {
    const request = new NextRequest('http://localhost/vi/accounts', {
      headers: { cookie: 'sb-test-auth-token=old', [REQUEST_USER_HEADER]: 'forged.context' },
    });
    updateSession.mockImplementationOnce(async () => {
      request.cookies.set('sb-test-auth-token', 'fresh');
      return { user: owner, response: NextResponse.next(),
        verifiedUser: Promise.resolve({ data: { user: owner }, error: null }),
        supabase: { from: () => ({ select: () => ({ eq: () => ({ single: async () => ({ data: { deleted_at: null } }) }) }) }) } };
    });
    const response = await proxy(request);
    const context = response.headers.get('x-middleware-request-' + REQUEST_USER_HEADER);
    expect(readRequestUser(context, authCookieBinding(request.cookies.getAll()))).toEqual(owner);
    expect(readRequestUser(context, authCookieBinding([{ name: 'sb-test-auth-token', value: 'old' }]))).toBeNull();
  });

  it('checks the authoritative owner again if its identity differs from the claims subject', async () => {
    const eq = vi.fn((column: string, id: string) => ({ single: async () => ({ data: { deleted_at: id === 'authoritative-owner' ? '2026-12-01' : null } }) }));
    updateSession.mockResolvedValueOnce({ user: owner, response: NextResponse.next(),
      verifiedUser: Promise.resolve({ data: { user: { ...owner, id: 'authoritative-owner' } }, error: null }),
      supabase: { from: () => ({ select: () => ({ eq }) }) } });
    const response = await proxy(new NextRequest('http://localhost/vi/accounts'));
    expect(eq).toHaveBeenCalledWith('id', 'authoritative-owner');
    expect(response.headers.get('location')).toBe('http://localhost/vi/account-deleted');
    expect(response.headers.get('x-middleware-request-' + REQUEST_USER_HEADER)).toBeNull();
  });

  it.each(['/vi/accounts/owner.svg', '/en/accounts/owner.png', '/vi/settings'])('always runs proxy for private path %s', (url) => {
    expect(unstable_doesMiddlewareMatch({ config, nextConfig: {}, url })).toBe(true);
  });

  it.each(['/perlora-emblem.webp', '/window.svg', '/_next/static/chunk.js'])('keeps static asset %s outside proxy', (url) => {
    expect(unstable_doesMiddlewareMatch({ config, nextConfig: {}, url })).toBe(false);
  });
});
