import { afterEach, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
import { updateSession } from './middleware';

const origin = 'https://latency-test.supabase.co';
const owner = '00000000-0000-4000-8000-000000000001';
let keys: CryptoKeyPair;
let jwk: JsonWebKey;
let fetchMock: ReturnType<typeof vi.fn>;
const encode = (value: unknown) => Buffer.from(JSON.stringify(value)).toString('base64url');

beforeAll(async () => {
  keys = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
  jwk = await crypto.subtle.exportKey('jwk', keys.publicKey);
});
beforeEach(() => {
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', origin);
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY', 'public-test-key');
  fetchMock = vi.fn(async (input: RequestInfo | URL) => {
    const url = new URL(input instanceof Request ? input.url : String(input));
    if (url.pathname === '/auth/v1/.well-known/jwks.json') {
      return Response.json({ keys: [{ ...jwk, kid: 'test-ec-key', alg: 'ES256', use: 'sig' }] });
    }
    if (url.pathname === '/auth/v1/user') return Response.json({ code: 'bad_jwt', msg: 'Invalid JWT' }, { status: 401 });
    throw new Error('Unexpected Auth request: ' + url.pathname);
  });
  vi.stubGlobal('fetch', fetchMock);
});
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

async function request({ expired = false, forged = false } = {}) {
  const now = Math.floor(Date.now() / 1000);
  const header = encode({ alg: 'ES256', kid: 'test-ec-key', typ: 'JWT' });
  const claims = { sub: owner, aud: 'authenticated', role: 'authenticated', iss: origin + '/auth/v1', iat: now - 60, exp: now + (expired ? -30 : 3600) };
  const payload = encode(claims);
  const signature = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, keys.privateKey, new TextEncoder().encode(header + '.' + payload));
  const accessToken = header + '.' + (forged ? encode({ ...claims, sub: 'forged-owner' }) : payload) + '.' + Buffer.from(signature).toString('base64url');
  const session = {
    access_token: accessToken, refresh_token: 'test-refresh-token', token_type: 'bearer',
    expires_in: 3600, expires_at: now + 3600,
    user: { id: 'untrusted-cookie-owner', aud: 'authenticated', app_metadata: {}, user_metadata: {}, created_at: new Date().toISOString() },
  };
  return new NextRequest('http://localhost/vi/accounts', {
    headers: { cookie: 'sb-latency-test-auth-token=base64-' + encode(session) },
  });
}

it('verifies a real ES256 signature and uses its subject instead of the cookie’s user object', async () => {
  const session = await updateSession(await request());
  expect(session.user?.id).toBe(owner);
  expect(fetchMock.mock.calls.some(([input]) => String(input).endsWith('/auth/v1/user'))).toBe(false);
});

it('rejects a modified subject even when the cookie contains a complete user object', async () => {
  const session = await updateSession(await request({ forged: true }));
  expect(session.user).toBeNull();
  expect(fetchMock.mock.calls.some(([input]) => String(input).endsWith('/auth/v1/user'))).toBe(true);
});

it('rejects an expired signed JWT when the Auth server also denies it', async () => {
  const session = await updateSession(await request({ expired: true }));
  expect(session.user).toBeNull();
});
