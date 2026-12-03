import { createHmac, timingSafeEqual } from 'node:crypto';
import type { User } from '@supabase/supabase-js';

// Private request header, overwritten by proxy. Never expose it in response headers or cookies.
export const REQUEST_USER_HEADER = 'x-perlora-request-user';
const PURPOSE = 'perlora:request-user:v1';
const MAX_LENGTH = 4096;
const MAX_AGE_MS = 5000;

/** Ignore UI cookies and ordering; include the current values of every Auth cookie chunk. */
export function authCookieBinding(cookies: { name: string; value: string }[]): string {
  return JSON.stringify(cookies
    .filter(c => c.value && (c.name.startsWith('sb-') || c.name.startsWith('supabase-auth')))
    .map(({ name, value }) => ({ name, value }))
    .sort((a, b) => a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
}

function key() {
  const secret = process.env.SUPABASE_SERVICE_ROLE_KEY;
  return secret ? createHmac('sha256', secret).update(PURPOSE).digest() : null;
}

/** Only call with the result of this request's successful Auth-server getUser(). */
export function signRequestUser(user: User, cookie: string, now = Date.now()): string | null {
  const signingKey = key();
  if (!signingKey) return null;
  const payload = Buffer.from(JSON.stringify({ at: now, user })).toString('base64url');
  const signature = createHmac('sha256', signingKey).update(cookie).update('\0').update(payload).digest('base64url');
  const context = payload + '.' + signature;
  return context.length <= MAX_LENGTH ? context : null;
}

export function readRequestUser(context: string | null, cookie: string, now = Date.now()): User | null {
  if (!context || context.length > MAX_LENGTH) return null;
  const signingKey = key();
  if (!signingKey) return null;
  try {
    const parts = context.split('.');
    if (parts.length !== 2) return null;
    if (!/^[A-Za-z0-9_-]+$/.test(parts[0]) || !/^[A-Za-z0-9_-]{43}$/.test(parts[1])) return null;
    const expected = createHmac('sha256', signingKey).update(cookie).update('\0').update(parts[0]).digest();
    const actual = Buffer.from(parts[1], 'base64url');
    if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) return null;
    const data = JSON.parse(Buffer.from(parts[0], 'base64url').toString('utf8'));
    if (!Number.isFinite(data.at) || data.at > now + 500 || now - data.at > MAX_AGE_MS) return null;
    if (typeof data.user?.id !== 'string' || !data.user.id) return null;
    return data.user as User;
  } catch {
    return null;
  }
}
