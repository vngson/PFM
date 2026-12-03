import type { SupabaseClient, User } from '@supabase/supabase-js';
import { deriveDefaultUsername } from './derive-default-username';

/** Call only with the user returned by successful server-side authentication. Uses owner RLS. */
export async function ensureUserProfile(
  supabase: SupabaseClient,
  user: Pick<User, 'id' | 'email'>,
): Promise<boolean> {
  const readOwn = () => supabase.from('profiles').select('id').eq('id', user.id).maybeSingle();
  const existing = await readOwn();
  if (existing.error) throw new Error(existing.error.message);
  if (existing.data) return false;

  const base = deriveDefaultUsername(user.email ?? 'user');
  for (let attempt = 0; attempt < 4; attempt++) {
    // RLS hides other owners' usernames. Resolve uniqueness at INSERT, not by probing them.
    const username = attempt === 0 ? base
      : `${base.slice(0, 25)}_${crypto.randomUUID().replace(/-/g, '').slice(0, 6)}`;
    const { error } = await supabase.from('profiles').insert({
      id: user.id, username, currency_code: 'VND', locale: 'vi-VN',
    });
    if (!error) return true;
    if (error.code !== '23505') throw new Error(error.message);

    // Another request may have created this owner already. Never upsert or revive a hidden/deleted row.
    const concurrent = await readOwn();
    if (concurrent.error) throw new Error(concurrent.error.message);
    if (concurrent.data) return false;
    if (attempt === 3) throw new Error(error.message);
  }
  return false;
}
