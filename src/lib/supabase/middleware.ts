// Helper để refresh session trong middleware.
// Tách ra để middleware.ts ở root được gọn.
import { createServerClient } from '@supabase/ssr';
import { AuthError } from '@supabase/supabase-js';
import { NextResponse, type NextRequest } from 'next/server';

const SUPABASE_AUTH_COOKIES = [
  'sb-access-token',
  'sb-refresh-token',
  'supabase-auth-token',
];

/** Best-effort clear cookies: match cả key không có suffix (vd sb-xxx-auth-token). */
function clearAuthCookies(request: NextRequest, response: NextResponse) {
  const names = new Set<string>(SUPABASE_AUTH_COOKIES);
  for (const c of request.cookies.getAll()) {
    if (
      c.name.startsWith('sb-') ||
      c.name.startsWith('supabase-auth') ||
      names.has(c.name)
    ) {
      names.add(c.name);
    }
  }
  for (const name of names) {
    request.cookies.delete(name);
    response.cookies.delete(name);
  }
}

/**
 * Refresh Supabase auth session trên mỗi request:
 * - Nếu token hết hạn → tự refresh bằng refresh token lưu trong cookies
 * - Ghi lại cookies mới cho cả downstream Server Components và browser
 * - Set cache headers để tránh CDN cache làm stale session
 *
 * Nếu refresh fail vì refresh_token bị server từ chối (vd user đã bị xóa,
 * key rotate, session bị revoke) → clear auth cookies để client không bị
 * stuck với stale token. Browser sẽ thấy như chưa login.
 */
export async function updateSession(request: NextRequest, verifyUser = false) {
  let supabaseResponse = NextResponse.next({ request });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value),
          );
          supabaseResponse = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options),
          );
        },
      },
    },
  );

  // Start authoritative verification early so proxy can overlap it with the profile read.
  const verifiedUser = verifyUser ? supabase.auth.getUser().catch(() => ({
    data: { user: null }, error: new AuthError('Authentication unavailable'),
  })) : null;

  // Verify signature/expiry locally; only verified subjects may start an owner-filtered profile read.
  const { data, error: claimsError } = await supabase.auth.getClaims();
  const subject = data?.claims?.sub;
  let user: { id: string } | null = !claimsError && typeof subject === 'string' && subject.length > 0
    ? { id: subject }
    : null;
  let error = claimsError;
  if (!user) {
    // Preserve the existing server verification when claims cannot be verified (e.g. JWKS unavailable).
    const verified = await (verifiedUser ?? supabase.auth.getUser());
    user = verified.data.user;
    error = verified.error ?? claimsError;
  }

  // Stale refresh token → clear cookies để request tiếp theo redirect về /login
  // thay vì lặp lại lỗi và throw trong requireUser.
  if (!user && error && (error.code === 'refresh_token_not_found' || error.code === 'invalid_grant')) {
    clearAuthCookies(request, supabaseResponse);
  }

  // getUser() can still refresh cookies while the profile read is running.
  return { get response() { return supabaseResponse; }, supabase, user, verifiedUser };
}
