'use server';

// Server Action cho transfer (chuyển tiền giữa 2 account của cùng user).
//
// Flow:
//   1. Validate input qua Zod (from, to, amount, date, note).
//   2. Verify cả 2 account thuộc user + chưa archive.
//   3. Validate from !== to và !(from.type === 'cash' && to.type === 'cash').
//   4. Insert 2 transactions cùng lúc:
//      - 1 expense row (account_id=from, amount, note='Chuyển tiền: ...')
//        → trigger trừ amount khỏi from.
//      - 1 income row  (account_id=to,   amount, note giống trên)
//        → trigger cộng amount vào to.
//      Cùng note để user nhận biết 2 row này = 1 transfer.
//   5. Revalidate paths liên quan.

import { revalidatePath } from 'next/cache';
import * as m from '@/paraglide/messages';
import { createClient, getUser } from '@/lib/supabase/server';
import { operationMetadata } from '@/features/transactions/operations';
import { transferSchema } from './schema';
import type { TransferInput } from './schema';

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

function formDataToObject(fd: FormData): Record<string, string> {
  const obj: Record<string, string> = {};
  for (const [k, v] of fd.entries()) {
    if (typeof v === 'string') obj[k] = v;
  }
  return obj;
}

export async function createTransfer(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const parsed = transferSchema({
    from_account_required: m.zod_account_required,
    to_account_required: m.zod_account_required,
    amount_required: m.zod_amount_required,
    amount_positive: m.zod_amount_positive,
    date_required: m.zod_date_required,
    date_invalid: m.zod_date_invalid,
    note_max: m.zod_note_max,
    fee_nonneg: m.zod_fee_nonneg,
    category_required: m.zod_category_required,
  }).safeParse(formDataToObject(formData));
  if (!parsed.success) {
    return { fieldErrors: parsed.error.flatten().fieldErrors };
  }

  const { supabase, user } = await requireUser();
  const data: TransferInput = parsed.data;

  // Validate from !== to (zod chưa refine vì cần so sánh giữa 2 field).
  if (data.from_account_id === data.to_account_id) {
    return { error: m.action_transfer_err_same_account() };
  }

  // Lookup cả 2 account cùng lúc.
  const { data: accounts, error: lookupErr } = await supabase
    .from('accounts')
    .select('id, type, is_archived, currency_code')
    .eq('user_id', user.id)
    .in('id', [data.from_account_id, data.to_account_id]);
  if (lookupErr) {
    return { error: lookupErr.message };
  }
  const fromAcc = accounts?.find((a) => a.id === data.from_account_id);
  const toAcc = accounts?.find((a) => a.id === data.to_account_id);
  if (!fromAcc || !toAcc) {
    return { error: m.action_account_err_not_found() };
  }
  if (fromAcc.is_archived || toAcc.is_archived) {
    return { error: m.action_account_err_archived() };
  }

  if (fromAcc.currency_code !== toAcc.currency_code) {
    return { error: m.transactions_operation_currency_mismatch() };
  }

  // Validate cash → cash (cash wallet không cần transfer — chỉ cần withdraw/deposit).
  if (fromAcc.type === 'cash' && toAcc.type === 'cash') {
    return { error: m.action_transfer_err_cash_to_cash() };
  }

  // Build 2-row payload: 1 expense trừ from, 1 income cộng to. Cùng note để
  // user nhận biết 2 row = 1 transfer. Trigger hiện tại handle income/expense
  // đúng → tự cập nhật current_balance 2 phía.
  const transferNote = (data.note ?? '').trim()
    ? `Chuyển tiền: ${data.note}`.trim()
    : 'Chuyển tiền';

  if (data.fee > 0) {
    const { data: category, error } = await supabase.from('categories').select('id, type')
      .eq('id', data.fee_category_id!).eq('user_id', user.id).maybeSingle();
    if (error) return { error: m.common_save_failed() };
    if (!category || category.type !== 'expense') return { fieldErrors: { fee_category_id: [m.zod_category_invalid()] } };
  }

  const operation = operationMetadata('transfer');
  const rows = [
    {
      ...operation,
      operation_role: 'movement' as const,
      user_id: user.id,
      account_id: data.from_account_id,
      category_id: null,
      type: 'expense' as const,
      amount: data.amount,
      occurred_at: data.occurred_at,
      note: transferNote,
    },
    {
      ...operation,
      operation_role: 'movement' as const,
      user_id: user.id,
      account_id: data.to_account_id,
      category_id: null,
      type: 'income' as const,
      amount: data.amount,
      occurred_at: data.occurred_at,
      note: transferNote,
    },
  ];

  const linkedRows = data.fee > 0 ? [...rows, {
    ...operation, operation_role: 'fee' as const, user_id: user.id,
    account_id: data.from_account_id, category_id: data.fee_category_id!, type: 'expense' as const,
    amount: data.fee, occurred_at: data.occurred_at,
    note: data.note ? `${m.transactions_operation_fee()}: ${data.note}` : m.transactions_operation_fee(),
  }] : rows;
  const { error: insErr } = await supabase.from('transactions').insert(linkedRows);
  if (insErr) {
    if (insErr.code === '23514') {
      return { error: m.action_err_check_violation() };
    }
    console.error('[transfer:create]', insErr.message);
    return { error: m.common_save_failed() };
  }

  revalidatePath('/transactions');
  revalidatePath('/accounts');
  revalidatePath('/dashboard');
  revalidatePath('/budgets');
  revalidatePath('/categories');
  return null;
}
