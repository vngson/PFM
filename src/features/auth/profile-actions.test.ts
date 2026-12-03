import { beforeEach, expect, it, vi } from 'vitest';

const { client, ensure, consent, redirect, revalidate } = vi.hoisted(() => ({
  client: { auth: { signInWithPassword: vi.fn(), verifyOtp: vi.fn() }, rpc: vi.fn() },
  ensure: vi.fn(), consent: vi.fn(), revalidate: vi.fn(),
  redirect: vi.fn((path: string) => { throw new Error(path); }),
}));
vi.mock('@/lib/supabase/server', () => ({ createClient: async () => client }));
vi.mock('@/lib/supabase/admin', () => ({ createAdminClient: () => ({ from: () => ({ insert: consent }) }) }));
vi.mock('./ensure-profile', () => ({ ensureUserProfile: ensure }));
vi.mock('next/navigation', () => ({ redirect }));
vi.mock('next/cache', () => ({ revalidatePath: revalidate }));
vi.mock('next/headers', () => ({ headers: async () => new Headers() }));
vi.mock('@/lib/auth/hash-ip', () => ({ hashIp: () => null }));
vi.mock('@/lib/i18n/locale-path', () => ({ getLocale: () => 'vi', buildLocalizedHref: (path: string) => '/vi' + path }));
vi.mock('@/paraglide/messages', () => ({
  zod_username_min: () => '', zod_username_max: () => '', zod_username_charset: () => '',
  zod_email_invalid: () => 'Invalid email', zod_password_min: () => '', zod_password_max: () => '',
  zod_password_required: () => 'Password required', zod_otp_invalid: () => 'Invalid OTP',
  auth_err_invalid_credentials: () => 'Invalid credentials', common_save_failed: () => 'Save failed',
}));
import { loginAction, verifyOtpAction } from './actions';
const user = { id: 'verified-owner', email: 'owner@example.com' };
function form() {
  const data = new FormData();
  data.set('email', user.email); data.set('password', 'existing-password');
  data.set('token', '12345678'); data.set('id', 'attacker-supplied-id');
  return data;
}
beforeEach(() => {
  vi.clearAllMocks();
  client.auth.signInWithPassword.mockResolvedValue({ data: { user }, error: null });
  client.auth.verifyOtp.mockResolvedValue({ data: { user }, error: null });
  ensure.mockResolvedValue(true);
  client.rpc.mockResolvedValue({ error: null });
  consent.mockResolvedValue({ error: null });
});

it('repairs only the Auth-server user at login without seeding categories or inventing consent', async () => {
  await expect(loginAction(null, form())).rejects.toThrow('/vi/dashboard');
  expect(ensure).toHaveBeenCalledWith(client, user);
  expect(client.rpc).not.toHaveBeenCalled();
  expect(consent).not.toHaveBeenCalled();
});

it('does not repair profiles for failed authentication', async () => {
  client.auth.signInWithPassword.mockResolvedValueOnce({ data: { user: null }, error: { message: 'invalid credentials' } });
  const log = vi.spyOn(console, 'error').mockImplementation(() => {});
  try { expect(await loginAction(null, form())).toEqual({ error: 'Invalid credentials' }); }
  finally { log.mockRestore(); }
  expect(ensure).not.toHaveBeenCalled();
  expect(redirect).not.toHaveBeenCalled();
});

it('does not continue to the dashboard when profile repair fails', async () => {
  ensure.mockRejectedValueOnce(new Error('RLS denied'));
  expect(await loginAction(null, form())).toEqual({ error: 'Save failed' });
  expect(revalidate).not.toHaveBeenCalled();
  expect(redirect).not.toHaveBeenCalled();
});

it('keeps signup category seeding and consent recording after creating a profile', async () => {
  await expect(verifyOtpAction(null, form())).rejects.toThrow('/vi/dashboard');
  expect(client.rpc).toHaveBeenCalledWith('seed_default_categories_for', { p_user_id: user.id });
  expect(consent).toHaveBeenCalledWith(expect.objectContaining({ user_id: user.id, consent_type: 'terms_and_privacy' }));
});

it('keeps repeat signup completion idempotent for an existing profile', async () => {
  ensure.mockResolvedValueOnce(false);
  await expect(verifyOtpAction(null, form())).rejects.toThrow('/vi/dashboard');
  expect(client.rpc).not.toHaveBeenCalled();
  expect(consent).not.toHaveBeenCalled();
});
