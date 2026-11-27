import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest, NextResponse } from 'next/server';

const { updateSession } = vi.hoisted(() => ({ updateSession: vi.fn() }));
vi.mock('@/lib/supabase/middleware', () => ({ updateSession }));
vi.mock('@/paraglide/server', () => ({
  paraglideMiddleware: async (_request: unknown, resolve: () => unknown) => resolve(),
}));
vi.mock('@/paraglide/runtime', () => ({ locales: ['vi', 'en'] }));

import { proxy } from './proxy';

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
