// Database types — phải khớp với schema trong supabase/migrations/0001_init_schema.sql
// Dùng cho typed Supabase client sau này (sẽ generate từ `supabase gen types` ở phase sau).

export type CategoryType = 'income' | 'expense';
export type AccountType =
  | 'cash'
  | 'bank'
  | 'credit_card'
  | 'e_wallet'
  | 'savings'
  | 'investment'
  | 'other';
export type TransactionType = 'income' | 'expense' | 'transfer';
export type RecurringFrequency =
  | 'daily'
  | 'weekly'
  | 'monthly'
  | 'yearly'
  | 'every_n_days';

export interface Profile {
  id: string;
  username: string;
  full_name: string | null;
  avatar_url: string | null;
  currency_code: string;
  locale: string;
  deleted_at: string | null;
  scheduled_purge_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface Category {
  id: string;
  user_id: string;
  name: string;
  type: CategoryType;
  icon_name: string;
  color: string;
  is_default: boolean;
  sort_order: number;
  /** Phí rút tiền mặc định (VND) cho category phí ATM. Null = không phải category phí ATM. */
  withdrawal_fee: number | null;
  created_at: string;
}

export interface Account {
  id: string;
  user_id: string;
  name: string;
  type: AccountType;
  currency_code: string;
  initial_balance: number;
  current_balance: number;
  icon_name: string | null;
  color: string | null;
  is_archived: boolean;
  created_at: string;
  updated_at: string;
}

export interface Transaction {
  operation_id: string | null;
  operation_kind: 'transfer' | 'withdrawal' | null;
  operation_role: 'movement' | 'fee' | null;
  id: string;
  user_id: string;
  account_id: string;
  category_id: string | null;
  type: TransactionType;
  amount: number;
  occurred_at: string;
  note: string | null;
  receipt_url: string | null;
  created_at: string;
  updated_at: string;
}

export interface Budget {
  id: string;
  user_id: string;
  category_id: string;
  amount: number;
  period_month: string; // YYYY-MM-01
  created_at: string;
}

export interface RecurringTransaction {
  id: string;
  user_id: string;
  account_id: string;
  category_id: string | null;
  type: TransactionType;
  amount: number;
  frequency: RecurringFrequency;
  interval_days: number | null;
  start_date: string;
  end_date: string | null;
  next_run_at: string;
  note: string | null;
  is_active: boolean;
  created_at: string;
}
