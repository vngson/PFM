import { beforeEach, expect, it, vi } from 'vitest';

const { resend, createClient } = vi.hoisted(() => {
  const resend = vi.fn();
  return { resend, createClient: vi.fn(async () => ({ auth: { resend } })) };
});
vi.mock('@/lib/supabase/server', () => ({ createClient }));
vi.mock('@/paraglide/messages', () => ({
  zod_email_invalid: () => 'Invalid email',
  auth_action_otp_failed: () => 'Could not resend',
  auth_verify_otp_resent: () => 'Code resent',
}));
import { resendOtpAction } from './resend-otp-action';

beforeEach(() => {
  vi.clearAllMocks();
  resend.mockResolvedValue({ error: null });
});

it('resends signup confirmation with email only, without asking for a password again', async () => {
  const data = new FormData();
  data.set('email', 'mobile-check@example.com');
  expect(await resendOtpAction(null, data)).toEqual({ success: 'Code resent' });
  expect(resend).toHaveBeenCalledExactlyOnceWith({ type: 'signup', email: 'mobile-check@example.com' });
});

it('rejects an invalid email before contacting the provider', async () => {
  const data = new FormData();
  data.set('email', 'invalid');
  expect(await resendOtpAction(null, data)).toEqual({ error: 'Invalid email' });
  expect(createClient).not.toHaveBeenCalled();
});

it('returns visible failure feedback for provider errors, including rate limits', async () => {
  resend.mockResolvedValue({ error: { status: 429, message: 'Rate limit exceeded' } });
  const data = new FormData();
  data.set('email', 'mobile-check@example.com');
  expect(await resendOtpAction(null, data)).toEqual({ error: 'Could not resend' });
});
