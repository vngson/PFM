import { describe, expect, it } from 'vitest';
import { groupTransactions, isReportableTransaction, operationMetadata, summarizeOperation } from './operations';
import type { Transaction } from '@/types/database';

function row(overrides: Partial<Transaction> = {}, currency = 'VND') {
  return {
    id: 'one', user_id: 'owner', account_id: 'account', category_id: null,
    type: 'expense', amount: 100, occurred_at: '2026-08-01', note: null,
    receipt_url: null, created_at: '', updated_at: '', operation_id: null,
    operation_kind: null, operation_role: null, ...overrides,
    account: { currency_code: currency },
  } satisfies Transaction & { account: { currency_code: string } };
}

describe('operation reporting', () => {
  it('keeps fees and ordinary income/spending, excludes internal and legacy transfers', () => {
    expect(isReportableTransaction(row())).toBe(true);
    expect(isReportableTransaction(row({ operation_role: 'fee' }))).toBe(true);
    expect(isReportableTransaction(row({ operation_role: 'movement' }))).toBe(false);
    expect(isReportableTransaction(row({ type: 'transfer' }))).toBe(false);
  });
  it('keeps all ledger entries while separating currencies in day totals', () => {
    const groups = groupTransactions([
      row(), row({ amount: 5, operation_role: 'fee' }),
      row({ amount: 200, operation_role: 'movement' }),
      row({ amount: 200, operation_role: 'movement', type: 'income' }),
      row({ amount: 10 }, 'USD'), row({ occurred_at: '2026-08-02', type: 'income', amount: 50 }),
    ]);
    expect(groups.map((group) => group.date)).toEqual(['2026-08-02', '2026-08-01']);
    expect(groups[1].rows).toHaveLength(5);
    expect(groups[1].byCurrency).toEqual({ VND: { count: 4, income: 0, expense: 105 }, USD: { count: 1, income: 0, expense: 10 } });
  });
  it('creates a separate identifier for each operation', () => {
    const first = operationMetadata('transfer');
    expect(first.operation_kind).toBe('transfer');
    expect(first.operation_id).not.toBe(operationMetadata('transfer').operation_id);
  });
  it('finds the real source/destination across an intermediary and separates its fee', () => {
    const entry = (id: string, name: string, type: 'income' | 'expense', role: 'movement' | 'fee', amount: number) => ({ ...row({ type, operation_role: role, amount }), account: { id, name, currency_code: 'VND' } });
    expect(summarizeOperation([
      entry('a','Source','expense','movement',100), entry('b','ATM bank','income','movement',100),
      entry('b','ATM bank','expense','movement',100), entry('cash','Cash','income','movement',100),
      entry('b','ATM bank','expense','fee',5),
    ])).toEqual({ currency: 'VND', amount: 100, fee: 5, from: 'Source', to: 'Cash' });
  });

});
