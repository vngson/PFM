import { cache } from 'react';
import { createClient, getUser } from '@/lib/supabase/server';
import type { Account, Category } from '@/types/database';
import * as m from '@/paraglide/messages';

async function requireUser() {
  const supabase = await createClient();
  const { data: { user } } = await getUser();
  if (!user) throw new Error(m.common_unauthorized());
  return { supabase, user };
}

export const listActiveAccounts = cache(async function listActiveAccounts(): Promise<Pick<Account, 'id' | 'name' | 'type' | 'currency_code' | 'color' | 'icon_name'>[]> {
  const { supabase, user } = await requireUser();
  const { data, error } = await supabase
    .from('accounts')
    .select('id, name, type, currency_code, color, icon_name')
    .eq('user_id', user.id)
    .eq('is_archived', false)
    .order('name', { ascending: true });
  if (error) throw new Error(error.message);
  return (data ?? []) as Pick<Account, 'id' | 'name' | 'type' | 'currency_code' | 'color' | 'icon_name'>[];
});

export const listCategoriesForSelect = cache(async function listCategoriesForSelect(): Promise<
  Pick<Category, 'id' | 'name' | 'type' | 'icon_name' | 'color' | 'withdrawal_fee'>[]
> {
  const { supabase, user } = await requireUser();
  const { data, error } = await supabase
    .from('categories')
    .select('id, name, type, icon_name, color, withdrawal_fee')
    .eq('user_id', user.id)
    .order('type', { ascending: true })
    .order('name', { ascending: true });
  if (error) throw new Error(error.message);
  return (data ?? []) as Pick<Category, 'id' | 'name' | 'type' | 'icon_name' | 'color' | 'withdrawal_fee'>[];
});
