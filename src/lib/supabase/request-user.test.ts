import type { User } from '@supabase/supabase-js';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { authCookieBinding, readRequestUser, signRequestUser } from './request-user';

const user = { id: 'verified-owner', email: 'owner@example.com', user_metadata: {} } as User;
const cookie = 'sb-test-auth-token=verified-session';
beforeEach(() => vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'private-test-secret'));
afterEach(() => vi.unstubAllEnvs());

it('binds all Auth chunks while ignoring order, cleared chunks and UI cookie changes', () => {
  const first = [{ name: 'sb-test-auth-token.1', value: 'b' }, { name: 'sb-test-auth-token.0', value: 'a' }];
  const second = [first[1], { name: 'PARAGLIDE_LOCALE', value: 'en' }, first[0], { name: 'sb-test-auth-token.2', value: '' }];
  expect(authCookieBinding(first)).toBe(authCookieBinding(second));
  expect(authCookieBinding(first)).not.toBe(authCookieBinding([first[0]]));
});

it('accepts a server-signed user only for the same request cookies', () => {
  const context = signRequestUser(user, cookie, 10000);
  expect(readRequestUser(context, cookie, 11000)).toEqual(user);
  expect(readRequestUser(context, 'sb-test-auth-token=another-session', 11000)).toBeNull();
});

it('rejects a modified user or signature', () => {
  const context = signRequestUser(user, cookie, 10000)!;
  const [payload, signature] = context.split('.');
  const forged = Buffer.from(JSON.stringify({ at: 10000, user: { id: 'another-owner' } })).toString('base64url');
  expect(readRequestUser(forged + '.' + signature, cookie, 11000)).toBeNull();
  expect(readRequestUser(payload + '.forged', cookie, 11000)).toBeNull();
  expect(readRequestUser(context + '!', cookie, 11000)).toBeNull();
});

it('rejects expired and future-dated snapshots', () => {
  const context = signRequestUser(user, cookie, 10000);
  expect(readRequestUser(context, cookie, 15001)).toBeNull();
  expect(readRequestUser(context, cookie, 9000)).toBeNull();
});

it('falls back when the private key is missing or rotated', () => {
  const context = signRequestUser(user, cookie, 10000);
  vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'rotated-secret');
  expect(readRequestUser(context, cookie, 10000)).toBeNull();
  vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', '');
  expect(readRequestUser(context, cookie, 10000)).toBeNull();
  expect(signRequestUser(user, cookie)).toBeNull();
});

it('caps request header size instead of truncating user metadata', () => {
  expect(signRequestUser({ ...user, user_metadata: { large: 'x'.repeat(5000) } }, cookie)).toBeNull();
  expect(readRequestUser('x'.repeat(5000), cookie)).toBeNull();
  expect(readRequestUser('invalid-json.invalid-signature', cookie)).toBeNull();
});
