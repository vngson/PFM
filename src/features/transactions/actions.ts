'use server';

// Server Actions cho transactions CRUD + helpers (summary, accounts list cho form).
// Mọi action đều: (1) re-validate zod, (2) check user đăng nhập, (3) RLS enforce tự động.
// Note: account.current_balance cập nhật tự động qua trigger trg_transactions_balance.

import { revalidatePath } from 'next/cache';
import * as m from '@/paraglide/messages';
import { createClient, getUser } from '@/lib/supabase/server';
import { listActiveAccounts as listActiveAccountsQuery, listCategoriesForSelect as listCategoriesForSelectQuery } from './queries';
import { REPORTABLE_FILTER } from './operations';
import { transactionSchema } from './schema';
import type { TransactionInput } from './schema';
import type { Account, Transaction } from '@/types/database';
import type { Category } from '@/types/database';

export type ActionState = {
  error?: string;
  fieldErrors?: Record<string, string[]>;
} | null;

async function requireUser() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await getUser();
  if (!user) {
    throw new Error(m.common_unauthorized());
  }
  return { supabase, user };
}

function transactionT() {
  return {
    account_required: m.zod_account_required,
    category_invalid: m.zod_category_invalid,
    transaction_type_required: m.zod_transaction_type_required,
    amount_required: m.zod_amount_required,
    amount_positive: m.zod_amount_positive,
    date_required: m.zod_date_required,
    date_invalid: m.zod_date_invalid,
    note_max: m.zod_note_max,
  };
}

function formDataToObject(fd: FormData): Record<string, string> {
  const obj: Record<string, string> = {};
  for (const [k, v] of fd.entries()) {
    if (typeof v === 'string') obj[k] = v;
  }
  return obj;
}

async function validateTransactionReferences(supabase: Awaited<ReturnType<typeof createClient>>, userId: string, data: TransactionInput) {
  const [account, category] = await Promise.all([
    supabase.from('accounts').select('id, is_archived').eq('user_id', userId).eq('id', data.account_id).maybeSingle(),
    data.category_id
      ? supabase.from('categories').select('id, type').eq('user_id', userId).eq('id', data.category_id).maybeSingle()
      : Promise.resolve({ data: null, error: null }),
  ]);
  if (account.error || category.error) return m.common_save_failed();
  if (!account.data) return m.action_account_err_not_found();
  if (account.data.is_archived) return m.action_account_err_archived();
  if (data.category_id && (!category.data || category.data.type !== data.type)) return m.zod_category_invalid();
  return null;
}

/** Lấy list account active của user — dùng cho dropdown trong form và tên hiển thị trong list. */
export async function listActiveAccounts() {
  return listActiveAccountsQuery();
}

export async function createTransaction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const parsed = transactionSchema(transactionT()).safeParse(formDataToObject(formData));
  if (!parsed.success) {
    return { fieldErrors: parsed.error.flatten().fieldErrors };
  }

  const { supabase, user } = await requireUser();
  const data: TransactionInput = parsed.data;

  if (data.type === 'transfer') return { error: m.transactions_operation_edit_blocked() };
  const referenceError = await validateTransactionReferences(supabase, user.id, data);
  if (referenceError) return { error: referenceError };

  const { error } = await supabase.from('transactions').insert({
    user_id: user.id,
    account_id: data.account_id,
    category_id: data.category_id ?? null,
    type: data.type,
    amount: data.amount,
    occurred_at: data.occurred_at,
    note: data.note ?? null,
  });

  if (error) {
    if (error.code === '23514') {
      return { error: m.action_err_check_violation() };
    }
    console.error('[transactions:create]', error.message);
    return { error: m.common_save_failed() };
  }

  revalidatePath('/transactions');
  revalidatePath('/dashboard');
  revalidatePath('/budgets');
  revalidatePath('/categories');
  revalidatePath('/accounts');
  return null;
}

export async function updateTransaction(
  id: string,
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const parsed = transactionSchema(transactionT()).safeParse(formDataToObject(formData));
  if (!parsed.success) {
    return { fieldErrors: parsed.error.flatten().fieldErrors };
  }

  const { supabase, user } = await requireUser();
  const data: TransactionInput = parsed.data;

  // Verify ownership (RLS cũng check, nhưng check tường minh cho error rõ ràng).
  const { data: existing } = await supabase
    .from('transactions')
    .select('user_id, operation_id')
    .eq('id', id)
    .single();
  if (!existing || existing.user_id !== user.id) {
    return { error: m.action_txn_err_not_found() };
  }

  if (existing.operation_id) return { error: m.transactions_operation_edit_blocked() };
  const referenceError = await validateTransactionReferences(supabase, user.id, data);
  if (referenceError) return { error: referenceError };

  const { error } = await supabase
    .from('transactions')
    .update({
      account_id: data.account_id,
      category_id: data.category_id ?? null,
      type: data.type,
      amount: data.amount,
      occurred_at: data.occurred_at,
      note: data.note ?? null,
    })
    .eq('id', id)
    .eq('user_id', user.id);

  if (error) {
    if (error.code === '23514') {
      return { error: m.action_err_check_violation() };
    }
    console.error('[transactions:update]', error.message);
    return { error: m.common_save_failed() };
  }

  revalidatePath('/transactions');
  revalidatePath('/dashboard');
  revalidatePath('/budgets');
  revalidatePath('/categories');
  revalidatePath('/accounts');
  return null;
}

export async function deleteTransaction(id: string): Promise<void> {
  const { supabase, user } = await requireUser();

  const { data: existing, error: lookupError } = await supabase
    .from('transactions').select('id, operation_id').eq('id', id).eq('user_id', user.id).maybeSingle();
  if (lookupError) throw new Error(lookupError.message);
  if (!existing) throw new Error(m.action_txn_err_not_found());
  let query = supabase.from('transactions').delete().eq('user_id', user.id);
  query = existing.operation_id ? query.eq('operation_id', existing.operation_id) : query.eq('id', id);
  const { error } = await query;

  if (error) {
    throw new Error(error.message);
  }

  revalidatePath('/transactions');
  revalidatePath('/dashboard');
  revalidatePath('/budgets');
  revalidatePath('/categories');
  revalidatePath('/accounts');
}

interface ListFilters {
  month?: string; // YYYY-MM; nếu thiếu thì tất cả
  account_id?: string;
  category_id?: string;
  start?: string;
  end?: string;
  min?: number;
  max?: number;
  currency?: string;
  offset?: number;
  scope?: 'actual' | 'internal';
  /** Filter theo loại giao dịch */
  type?: Transaction['type'];
  /** Tìm theo note (case-insensitive, partial match) */
  q?: string;
  /** Cursor pagination: chỉ lấy txns occurred_at < before */
  before?: string; // YYYY-MM-DD
  limit?: number;
}

export interface TransactionListResult {
  rows: (Transaction & {
    account: Pick<Account, 'id' | 'name' | 'currency_code' | 'color' | 'icon_name'>;
    category: Pick<Category, 'id' | 'name' | 'icon_name' | 'color' | 'type'> | null;
  })[];
  /** Có còn txns cũ hơn `before` không? */
  hasMore: boolean;
}

/** Lấy danh sách transaction của user, có thể filter theo tháng / account / category / type / search / cursor. */
export async function listTransactions(
  filters: ListFilters = {},
): Promise<TransactionListResult> {
  const { supabase, user } = await requireUser();
  const limit = filters.limit ?? 50;

  let q = supabase
    .from('transactions')
    .select(
      '*, account:accounts!inner(id, name, currency_code, color, icon_name), category:categories(id, name, icon_name, color, type)',
    )
    .eq('user_id', user.id)
    .order('occurred_at', { ascending: false })
    .order('created_at', { ascending: false })
    .order('id', { ascending: false })
    .range(filters.offset ?? 0, (filters.offset ?? 0) + limit); // +1 để detect hasMore

  if (filters.month && !filters.start && !filters.end) {
    // month = 'YYYY-MM' → khoảng [YYYY-MM-01, YYYY-MM-last]
    const [y, m] = filters.month.split('-').map(Number);
    if (y && m) {
      const start = `${y}-${String(m).padStart(2, '0')}-01`;
      const lastDay = new Date(y, m, 0).getDate();
      const end = `${y}-${String(m).padStart(2, '0')}-${lastDay}`;
      q = q.gte('occurred_at', start).lte('occurred_at', end);
    }
  }
  if (filters.start) q = q.gte('occurred_at', filters.start);
  if (filters.end) q = q.lte('occurred_at', filters.end);
  if (filters.min !== undefined) q = q.gte('amount', filters.min);
  if (filters.max !== undefined) q = q.lte('amount', filters.max);
  if (filters.currency) q = q.eq('account.currency_code', filters.currency);
  if (filters.account_id) {
    q = q.eq('account_id', filters.account_id);
  }
  if (filters.category_id === 'none') q = q.is('category_id', null);
  else if (filters.category_id) q = q.eq('category_id', filters.category_id);
  if (filters.scope === 'actual') q = q.or(REPORTABLE_FILTER).neq('type', 'transfer');
  if (filters.scope === 'internal') q = q.eq('operation_role', 'movement');
  if (filters.type === 'transfer') {
    // Current transfers/withdrawals are debit-credit movements; keep legacy transfers too.
    q = q.or('type.eq.transfer,operation_role.eq.movement');
  } else if (filters.type) q = q.eq('type', filters.type);
  if (filters.before) q = q.lt('occurred_at', filters.before);
  if (filters.q && filters.q.trim()) {
    // ilike trên note; % là wildcard, %q% chứa q. Supabase không escape %/_ → dùng raw.
    const escaped = filters.q.trim().replace(/[%_]/g, (c) => `\\${c}`);
    q = q.ilike('note', `%${escaped}%`);
  }

  const { data, error } = await q;
  if (error) throw new Error(error.message);
  const rows = ((data ?? []) as never[]).slice(0, limit);
  return { rows, hasMore: (data ?? []).length > limit };
}

export type TransactionSummary = {
  month: string;
  income: number;
  expense: number;
  net: number;
  count: number;
  byCurrency: Record<string, { income: number; expense: number; net: number; count: number }>;
};

/** Tính tổng thu/chi theo tháng, group theo currency (vì user có thể có nhiều loại tiền). */
export async function getMonthSummary(month: string): Promise<TransactionSummary> {
  const { supabase } = await requireUser();

  const [y, m] = month.split('-').map(Number);
  if (!y || !m) {
    return { month, income: 0, expense: 0, net: 0, count: 0, byCurrency: {} };
  }
  const { data, error } = await supabase.rpc('get_month_totals', { p_month: `${month}-01` });
  if (error) throw new Error(error.message);
  const byCurrency: TransactionSummary['byCurrency'] = {};
  let totalIncome = 0, totalExpense = 0, totalCount = 0;
  for (const row of data ?? []) {
    const income = Number(row.income), expense = Number(row.expense), count = Number(row.posting_count);
    byCurrency[row.currency_code] = { income, expense, net: income - expense, count };
    totalIncome += income; totalExpense += expense; totalCount += count;
  }

  return {
    month,
    income: totalIncome,
    expense: totalExpense,
    net: totalIncome - totalExpense,
    count: totalCount,
    byCurrency,
  };
}

/** Lấy danh sách category của user — dùng cho dropdown trong form. */
export async function listCategoriesForSelect() {
  return listCategoriesForSelectQuery();
}

/** Đọc mọi bút toán của nhóm, không phụ thuộc bộ lọc/phân trang đang xem. */
export async function getTransactionOperation(operationId: string): Promise<TransactionListResult['rows']> {
  const { supabase, user } = await requireUser();
  const { data, error } = await supabase.from('transactions')
    .select('*, account:accounts!inner(id, name, currency_code, color, icon_name), category:categories(id, name, icon_name, color, type)')
    .eq('user_id', user.id).eq('operation_id', operationId)
    .order('type', { ascending: true }).order('created_at', { ascending: true });
  if (error) throw new Error(error.message);
  return (data ?? []) as TransactionListResult['rows'];
}
