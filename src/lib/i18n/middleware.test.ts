import { describe, expect, it, vi } from 'vitest';
import { NextRequest, NextResponse } from 'next/server';

const { updateSession } = vi.hoisted(() => ({ updateSession: vi.fn(async () => ({
  response: NextResponse.next(), user: null, supabase: {},
})) }));
vi.mock('@/lib/supabase/middleware', () => ({ updateSession }));

import { proxy } from '@/proxy';

describe('real Paraglide proxy integration', () => {
  it.each(['en', 'vi'])('runs auth and forwards the %s URL locale to RSC requests', async (locale) => {
    updateSession.mockClear();
    const response = await proxy(new NextRequest(`http://localhost:3456/${locale}/dashboard`, {
      headers: { RSC: '1', cookie: `PARAGLIDE_LOCALE=${locale === 'en' ? 'vi' : 'en'}` },
    }));
    expect(updateSession).toHaveBeenCalledOnce();
    expect(response).toBeInstanceOf(NextResponse);
    expect(response.headers.get('x-middleware-request-x-paraglide-locale')).toBe(locale);
    expect(response.headers.get('set-cookie')).toContain(`PARAGLIDE_LOCALE=${locale}`);
  });
});
