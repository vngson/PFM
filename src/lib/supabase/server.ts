// Server client — dùng trong Server Components, Server Actions, Route Handlers
// Đọc/ghi cookies qua Next.js cookies() API
import { createServerClient } from '@supabase/ssr';
import { cookies } from 'next/headers';
import { cache } from 'react';
import { headers } from 'next/headers';
import { authCookieBinding, readRequestUser, REQUEST_USER_HEADER } from './request-user';

/**
 * Lấy Supabase client phía server. Tự động forward cookies từ request
 * và ghi lại cookies mới vào response (cho việc refresh session).
 *
 * Lưu ý: trong Next.js 15 `cookies()` là async — phải await.
 */
// Chỉ dùng lại trong cùng một lượt render RSC; không chia sẻ phiên giữa các request.
export const createClient = cache(async function createClient() {
  const cookieStore = await cookies();

  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet) {
          try {
            cookiesToSet.forEach(({ name, value, options }) => {
              cookieStore.set(name, value, options);
            });
          } catch {
            // Bị gọi từ Server Component (read-only context).
            // Bỏ qua — middleware sẽ refresh session.
          }
        },
      },
    },
  );
});

/** Xác thực với Supabase một lần trong mỗi lượt render. */
export const getUser = cache(async () => {
  const requestHeaders = await headers();
  // Server Actions may have signed out/refreshed since proxy ran: use mutable cookies(), not the original header.
  const currentCookies = await cookies();
  const user = readRequestUser(requestHeaders.get(REQUEST_USER_HEADER), authCookieBinding(currentCookies.getAll()));
  if (user) return { data: { user }, error: null };
  const supabase = await createClient();
  return supabase.auth.getUser();
});

// Compatibility for shared request loaders from the remote changes.
export const getRequestUser = cache(async () => {
  const { data: { user } } = await getUser();
  return user;
});
