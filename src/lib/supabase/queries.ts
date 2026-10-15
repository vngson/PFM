import { cache } from 'react';
import { createClient, getRequestUser } from './server';
import { readAllRows } from './read-all';
import type { Account, Category, Transaction } from '@/types/database';

export const getAccountRows = cache(async () => {
  const supabase = await createClient();
  const user = await getRequestUser();
  if (!user) throw new Error('Unauthorized');
  const { data, error } = await supabase.from('accounts')
    .select('id, name, type, currency_code, color, icon_name, current_balance, is_archived')
    .eq('user_id', user.id).order('name');
  if (error) throw new Error(error.message);
  return (data ?? []) as Pick<Account, 'id' | 'name' | 'type' | 'currency_code' | 'color' | 'icon_name' | 'current_balance' | 'is_archived'>[];
});

export const getCategoryRows = cache(async () => {
  const supabase = await createClient();
  const user = await getRequestUser();
  if (!user) throw new Error('Unauthorized');
  const { data, error } = await supabase.from('categories')
    .select('id, name, type, icon_name, color, withdrawal_fee')
    .eq('user_id', user.id).order('type').order('name');
  if (error) throw new Error(error.message);
  return (data ?? []) as Pick<Category, 'id' | 'name' | 'type' | 'icon_name' | 'color' | 'withdrawal_fee'>[];
});

export interface MonthTransaction extends Pick<Transaction, 'id' | 'type' | 'amount' | 'note' | 'occurred_at'> {
  category: Pick<Category, 'id' | 'name' | 'icon_name' | 'color' | 'withdrawal_fee'> | null;
  account: Pick<Account, 'currency_code'> | null;
}

export const getMonthTransactions = cache(async (month: string): Promise<MonthTransaction[]> => {
  const supabase = await createClient();
  const user = await getRequestUser();
  if (!user) throw new Error('Unauthorized');
  const [year, monthNumber] = month.split('-').map(Number);
  if (!year || !monthNumber || monthNumber < 1 || monthNumber > 12) return [];
  const endDay = new Date(Date.UTC(year, monthNumber, 0)).getUTCDate();
  return await readAllRows(supabase.from('transactions')
    .select('id, type, amount, note, occurred_at, category:categories(id, name, icon_name, color, withdrawal_fee), account:accounts(currency_code)')
    .eq('user_id', user.id)
    .gte('occurred_at', `${month}-01`).lte('occurred_at', `${month}-${endDay}`)
    .order('occurred_at', { ascending: false })
    .order('created_at', { ascending: false })
    .order('id', { ascending: false })) as unknown as MonthTransaction[];
});
