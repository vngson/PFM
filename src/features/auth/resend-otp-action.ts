'use server';

import { createClient } from '@/lib/supabase/server';
import { requestPasswordResetSchema } from './schema';
import * as m from '@/paraglide/messages';

type ResendState = { error?: string; success?: string } | null;

export async function resendOtpAction(_previous: ResendState, formData: FormData): Promise<ResendState> {
  const parsed = requestPasswordResetSchema({ email_invalid: m.zod_email_invalid })
    .safeParse({ email: formData.get('email') });
  if (!parsed.success) return { error: m.zod_email_invalid() };

  const supabase = await createClient();
  const { error } = await supabase.auth.resend({ type: 'signup', email: parsed.data.email });
  if (error) return { error: m.auth_action_otp_failed() };
  return { success: m.auth_verify_otp_resent() };
}
