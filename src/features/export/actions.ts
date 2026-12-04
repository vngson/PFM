'use server';

// CSV and styled Excel exports share the same authenticated queries.

import { createClient } from '@/lib/supabase/server';
import * as m from '@/paraglide/messages';
import type { ExportColumn, ExportFormat, RowTone } from './spreadsheet';

function csvEscape(value: unknown): string {
  if (value === null || value === undefined) return '';
  const s = String(value);
  // Escape nếu chứa comma, quote, newline hoặc CR
  if (/[",\r\n]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

function toCsv(rows: Record<string, unknown>[]): string {
  if (rows.length === 0) return '';
  const headers = Object.keys(rows[0]!);
  const lines = [headers.map(csvEscape).join(',')];
  for (const row of rows) {
    lines.push(headers.map((h) => csvEscape(row[h])).join(','));
  }
  // BOM + CRLF cho Excel
  return '﻿' + lines.join('\r\n');
}

function exportStamp(): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Ho_Chi_Minh', hourCycle: 'h23',
    year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit',
  }).formatToParts(new Date());
  const part = (type: Intl.DateTimeFormatPartTypes) => parts.find((p) => p.type === type)!.value;
  return `${part('year')}-${part('month')}-${part('day')}_${part('hour')}-${part('minute')}-${part('second')}`;
}

export interface ExportResult {
  filename: string;
  content: string;
  format: ExportFormat;
}

async function makeExport(
  format: ExportFormat,
  name: string,
  title: string,
  columns: ExportColumn[],
  rows: Record<string, unknown>[],
  tones?: RowTone[],
): Promise<ExportResult> {
  if (format !== 'csv' && format !== 'xlsx') throw new Error('Invalid export format');
  const stamp = exportStamp();
  const content = format === 'csv'
    ? toCsv(rows)
    : await (await import('./spreadsheet')).createSpreadsheet(
      title, m.export_report_subtitle({ date: stamp.slice(0, 10), count: rows.length }), columns, rows, tones,
    );
  return { filename: `${name}-${stamp}.${format}`, content, format };
}

export async function exportTransactions(format: ExportFormat = 'csv'): Promise<ExportResult> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error('Unauthorized');

  const { data, error } = await supabase
    .from('transactions')
    .select(
      'occurred_at, type, amount, note, operation_id, operation_kind, operation_role, account:accounts(name, currency_code), category:categories(name)',
    )
    .eq('user_id', user.id)
    .order('occurred_at', { ascending: false });
  if (error) throw new Error(error.message);

  const kindLabels: Record<string, () => string> = {
    transfer: m.transfer_form_title,
    withdrawal: m.transactions_operation_withdrawal,
  };
  const roleLabels: Record<string, () => string> = {
    movement: m.transactions_operation_movement,
    fee: m.transactions_operation_fee,
  };
  const rows = (data ?? []).map((t) => {
    const account = t.account as unknown as { name: string; currency_code: string } | { name: string; currency_code: string }[] | null;
    const category = t.category as unknown as { name: string } | { name: string }[] | null;
    const acc = Array.isArray(account) ? account[0] : account;
    const cat = Array.isArray(category) ? category[0] : category;
    return {
      [m.csv_txn_col_date()]: t.occurred_at,
      [m.csv_txn_col_type()]: format === 'xlsx'
        ? t.type === 'income' ? m.csv_type_income() : t.type === 'expense' ? m.csv_type_expense() : m.transactions_type_transfer()
        : t.type,
      [m.csv_txn_col_amount()]: t.amount,
      [m.csv_txn_col_currency()]: acc?.currency_code ?? '',
      [m.csv_txn_col_account()]: acc?.name ?? '',
      [m.csv_txn_col_category()]: cat?.name ?? '',
      [m.csv_txn_col_note()]: t.note ?? '',
      [m.csv_txn_col_operation()]: t.operation_id ?? '',
      [m.csv_txn_col_operation_kind()]: format === 'xlsx' ? kindLabels[t.operation_kind]?.() ?? t.operation_kind ?? '' : t.operation_kind ?? '',
      [m.csv_txn_col_operation_role()]: format === 'xlsx' ? roleLabels[t.operation_role]?.() ?? t.operation_role ?? '' : t.operation_role ?? '',
    };
  });

  return makeExport(format, 'transactions', m.nav_transactions(), [
    { header: m.csv_txn_col_date(), width: 15, kind: 'date' },
    { header: m.csv_txn_col_type(), width: 15 },
    { header: m.csv_txn_col_amount(), width: 24, kind: 'money' },
    { header: m.csv_txn_col_currency(), width: 12 },
    { header: m.csv_txn_col_account(), width: 28 },
    { header: m.csv_txn_col_category(), width: 28 },
    { header: m.csv_txn_col_note(), width: 48 },
    { header: m.csv_txn_col_operation(), width: 40 },
    { header: m.csv_txn_col_operation_kind(), width: 18 },
    { header: m.csv_txn_col_operation_role(), width: 18 },
  ], rows, (data ?? []).map((t) => t.operation_role === 'movement' ? 'movement' : t.type === 'income' ? 'income' : t.type === 'expense' ? 'expense' : 'movement'));
}

export async function exportAccounts(format: ExportFormat = 'csv'): Promise<ExportResult> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error('Unauthorized');

  const { data, error } = await supabase
    .from('accounts')
    .select('name, type, currency_code, initial_balance, current_balance, is_archived')
    .eq('user_id', user.id)
    .order('name');
  if (error) throw new Error(error.message);

  const typeLabels: Record<string, () => string> = {
    cash: m.accounts_type_cash, bank: m.accounts_type_bank,
    credit_card: m.accounts_type_credit_card, e_wallet: m.accounts_type_e_wallet,
    savings: m.accounts_type_savings, investment: m.accounts_type_investment,
    other: m.accounts_type_other,
  };
  const rows = (data ?? []).map((a) => ({
    [m.csv_account_col_name()]: a.name,
    [m.csv_account_col_type()]: format === 'xlsx' ? typeLabels[a.type]?.() ?? a.type : a.type,
    [m.csv_account_col_currency()]: a.currency_code,
    [m.csv_account_col_initial_balance()]: a.initial_balance,
    [m.csv_account_col_current_balance()]: a.current_balance,
    [m.csv_account_col_archived()]: a.is_archived ? m.csv_yes() : m.csv_no(),
  }));

  return makeExport(format, 'accounts', m.nav_accounts(), [
    { header: m.csv_account_col_name(), width: 32 },
    { header: m.csv_account_col_type(), width: 20 },
    { header: m.csv_account_col_currency(), width: 12 },
    { header: m.csv_account_col_initial_balance(), width: 24, kind: 'money' },
    { header: m.csv_account_col_current_balance(), width: 24, kind: 'money' },
    { header: m.csv_account_col_archived(), width: 14 },
  ], rows);
}

export async function exportCategories(format: ExportFormat = 'csv'): Promise<ExportResult> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error('Unauthorized');

  const { data, error } = await supabase
    .from('categories')
    .select('name, type, icon_name, color, is_default')
    .eq('user_id', user.id)
    .order('type')
    .order('name');
  if (error) throw new Error(error.message);

  const rows = (data ?? []).map((c) => ({
    [m.csv_category_col_name()]: c.name,
    [m.csv_category_col_type()]: c.type === 'income' ? m.csv_type_income() : m.csv_type_expense(),
    Icon: c.icon_name,
    [m.csv_category_col_color()]: c.color,
    [m.csv_category_col_default()]: c.is_default ? m.csv_yes() : m.csv_no(),
  }));

  return makeExport(format, 'categories', m.categories_page_title(), [
    { header: m.csv_category_col_name(), width: 32 },
    { header: m.csv_category_col_type(), width: 18 },
    { header: 'Icon', width: 24 },
    { header: m.csv_category_col_color(), width: 16, kind: 'color' },
    { header: m.csv_category_col_default(), width: 16 },
  ], rows);
}
