import { beforeEach, describe, expect, it, vi } from 'vitest';

const { responses, queries, writes, db, getUser } = vi.hoisted(() => {
  type Result = { data: unknown; error: { message: string; code?: string } | null };
  const responses = new Map<string, Result[]>();
  const queries: { table: string; methods: Record<string, ReturnType<typeof vi.fn>> }[] = [];
  const writes: { table: string; method: string; data?: unknown }[] = [];
  const db = { from: vi.fn((table: string) => {
    const query: Record<string, unknown> = {};
    const methods: Record<string, ReturnType<typeof vi.fn>> = {};
    for (const method of ['select', 'eq', 'in', 'order', 'limit', 'maybeSingle', 'single']) {
      methods[method] = vi.fn().mockReturnValue(query);
      query[method] = methods[method];
    }
    for (const method of ['insert', 'update', 'delete']) {
      methods[method] = vi.fn((data?: unknown) => { writes.push({ table, method, data }); return query; });
      query[method] = methods[method];
    }
    query.then = (resolve: (result: Result) => unknown, reject: (error: unknown) => unknown) =>
      Promise.resolve(responses.get(table)?.shift() ?? { data: null, error: null }).then(resolve, reject);
    queries.push({ table, methods });
    return query;
  }) };
  return { responses, queries, writes, db, getUser: vi.fn() };
});
vi.mock('@/lib/supabase/server', () => ({ createClient: async () => db, getUser }));
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));

import { createTransfer } from '@/features/transfer/actions';
import { createWithdrawal } from '@/features/withdrawal/actions';
import { createTransaction, deleteTransaction, getTransactionOperation, updateTransaction } from './actions';

const U = '10000000-0000-4000-8000-000000000001';
const A = '20000000-0000-4000-8000-000000000001';
const B = '20000000-0000-4000-8000-000000000002';
const C = '20000000-0000-4000-8000-000000000003';
const CAT = '30000000-0000-4000-8000-000000000001';
const OP = '40000000-0000-4000-8000-000000000001';
const source = { id: A, type: 'bank', name: 'Source', currency_code: 'VND', is_archived: false };
const bank = { ...source, id: B, name: 'ATM bank' };
const cash = { ...source, id: C, name: 'Cash', type: 'cash' };
const ok = (data: unknown) => ({ data, error: null });
function fd(values: Record<string, string>) { const form = new FormData(); for (const [key, value] of Object.entries(values)) form.set(key, value); return form; }
const transfer = (overrides = {}) => fd({ from_account_id: A, to_account_id: B, amount: '100', occurred_at: '2026-08-15', note: '', ...overrides });
const withdrawal = (overrides = {}) => fd({ source_account_id: A, withdrawal_bank_account_id: A, category_id: '', amount: '100', fee: '0', occurred_at: '2026-08-15', note: '', ...overrides });
const ordinary = () => fd({ account_id: A, category_id: CAT, type: 'expense', amount: '20', occurred_at: '2026-08-15', note: 'Lunch' });
type Posting = { account_id: string; amount: number; type: 'income' | 'expense'; operation_id: string; operation_kind: string; operation_role: string };
function posted() { return writes.find((write) => write.table === 'transactions' && write.method === 'insert')!.data as Posting[]; }

beforeEach(() => {
  vi.clearAllMocks(); responses.clear(); queries.length = 0; writes.length = 0;
  getUser.mockResolvedValue({ data: { user: { id: U } } });
});

describe('linked transfers', () => {
  it('inserts both sides together with one operation id and owner scope', async () => {
    responses.set('accounts', [ok([source, bank])]);
    expect(await createTransfer(null, transfer())).toBeNull();
    const rows = posted();
    expect(rows.map((row) => row.type)).toEqual(['expense', 'income']);
    expect(rows.every((row) => row.operation_kind === 'transfer' && row.operation_role === 'movement')).toBe(true);
    expect(new Set(rows.map((row) => row.operation_id)).size).toBe(1);
    expect(queries[0].methods.eq).toHaveBeenCalledWith('user_id', U);
    expect(writes).toHaveLength(1);
  });

  it('records an optional transfer fee as actual spending in the same group', async () => {
    responses.set('accounts', [ok([source, bank])]);
    responses.set('categories', [ok({ id: CAT, type: 'expense' })]);
    expect(await createTransfer(null, transfer({ fee: '3', fee_category_id: CAT }))).toBeNull();
    const rows = posted();
    expect(rows).toHaveLength(3);
    expect(rows[2]).toMatchObject({ account_id: A, type: 'expense', amount: 3, operation_role: 'fee', operation_id: rows[0].operation_id });
    expect((await createTransfer(null, transfer({ fee: '3' })))?.fieldErrors?.fee_category_id).toBeDefined();
  });
  it('rejects different currencies and missing/foreign accounts without inserting', async () => {
    responses.set('accounts', [ok([source, { ...bank, currency_code: 'USD' }]), ok([source])]);
    expect((await createTransfer(null, transfer()))?.error).toBeTruthy();
    expect((await createTransfer(null, transfer()))?.error).toBeTruthy();
    expect(writes).toHaveLength(0);
  });
  it('rejects same-account, archived and non-finite transfers', async () => {
    expect((await createTransfer(null, transfer({ to_account_id: A })))?.error).toBeTruthy();
    responses.set('accounts', [ok([source, { ...bank, is_archived: true }])]);
    expect((await createTransfer(null, transfer()))?.error).toBeTruthy();
    expect((await createTransfer(null, transfer({ amount: 'Infinity' })))?.fieldErrors).toBeDefined();
    expect(writes).toHaveLength(0);
  });
});

describe('linked withdrawals', () => {
  it('supports a free withdrawal without an ATM category or zero-valued posting', async () => {
    responses.set('accounts', [ok(source), ok(source), ok(cash)]);
    expect(await createWithdrawal(null, withdrawal())).toBeNull();
    const rows = posted();
    expect(rows).toHaveLength(2);
    expect(rows.every((row) => row.amount === 100 && row.operation_role === 'movement')).toBe(true);
    expect(new Set(rows.map((row) => row.operation_id)).size).toBe(1);
    expect(queries.filter((query) => query.table === 'categories')).toHaveLength(0);
  });

  it('treats an empty fee input as a free withdrawal, matching the form hint', async () => {
    responses.set('accounts', [ok(source), ok(source), ok(cash)]);
    expect(await createWithdrawal(null, withdrawal({ fee: '' }))).toBeNull();
    expect(posted()).toHaveLength(2);
    expect(posted().every((row) => row.operation_role === 'movement')).toBe(true);
  });
  it('links a cross-bank withdrawal and its fee while preserving each account delta', async () => {
    responses.set('accounts', [ok(source), ok(bank), ok(cash)]);
    responses.set('categories', [ok({ id: CAT, type: 'expense' })]);
    expect(await createWithdrawal(null, withdrawal({ withdrawal_bank_account_id: B, category_id: CAT, fee: '5' }))).toBeNull();
    const rows = posted();
    expect(rows).toHaveLength(5);
    expect(rows.filter((row) => row.operation_role === 'fee')).toMatchObject([{ account_id: B, type: 'expense', amount: 5 }]);
    const net = (account: string) => rows.filter((row) => row.account_id === account).reduce((total, row) => total + (row.type === 'income' ? row.amount : -row.amount), 0);
    expect([net(A), net(B), net(C)]).toEqual([-100, -5, 100]);
    expect(rows.every((row) => row.operation_id === rows[0].operation_id && row.operation_kind === 'withdrawal')).toBe(true);
  });

  it('creates a cash wallet in the withdrawal currency instead of mixing USD and VND', async () => {
    responses.set('accounts', [ok({ ...source, currency_code: 'USD' }), ok({ ...source, currency_code: 'USD' }), ok(null), ok({ ...cash, currency_code: 'USD' })]);
    expect(await createWithdrawal(null, withdrawal())).toBeNull();
    expect(writes.find((write) => write.table === 'accounts')!.data).toMatchObject({ type: 'cash', currency_code: 'USD' });
    expect(queries.filter((query) => query.table === 'accounts')[2].methods.eq).toHaveBeenCalledWith('currency_code', 'USD');
  });
  it('requires an owned expense category for a positive fee', async () => {
    expect((await createWithdrawal(null, withdrawal({ fee: '5' })))?.fieldErrors?.category_id).toBeDefined();
    responses.set('accounts', [ok(source), ok(source)]);
    responses.set('categories', [ok(null)]);
    expect((await createWithdrawal(null, withdrawal({ category_id: CAT, fee: '5' })))?.fieldErrors?.category_id).toBeDefined();
    expect(writes).toHaveLength(0);
  });
  it('rejects cross-currency withdrawals before creating cash or postings', async () => {
    responses.set('accounts', [ok(source), ok({ ...bank, currency_code: 'USD' })]);
    expect((await createWithdrawal(null, withdrawal({ withdrawal_bank_account_id: B })))?.error).toBeTruthy();
    expect(writes).toHaveLength(0);
  });
});

describe('operation ownership and whole-group mutations', () => {
  it('blocks editing only one side of an operation', async () => {
    responses.set('transactions', [ok({ user_id: U, operation_id: OP })]);
    expect((await updateTransaction(A, null, ordinary()))?.error).toBeTruthy();
    expect(writes).toHaveLength(0);
  });
  it('deletes the entire group scoped to its owner', async () => {
    responses.set('transactions', [ok({ id: A, operation_id: OP }), ok(null)]);
    await deleteTransaction(A);
    expect(writes).toEqual([{ table: 'transactions', method: 'delete', data: undefined }]);
    const mutation = queries.at(-1)!;
    expect(mutation.methods.eq).toHaveBeenCalledWith('user_id', U);
    expect(mutation.methods.eq).toHaveBeenCalledWith('operation_id', OP);
    expect(mutation.methods.eq).not.toHaveBeenCalledWith('id', A);
  });
  it('does not delete a missing or foreign transaction', async () => {
    responses.set('transactions', [ok(null)]);
    await expect(deleteTransaction(A)).rejects.toThrow();
    expect(writes).toHaveLength(0);
  });
  it('loads every group entry with an explicit owner predicate', async () => {
    responses.set('transactions', [ok([])]);
    await getTransactionOperation(OP);
    expect(queries[0].methods.eq).toHaveBeenCalledWith('user_id', U);
    expect(queries[0].methods.eq).toHaveBeenCalledWith('operation_id', OP);
  });
  it('checks ordinary transaction references and ignores forged operation metadata', async () => {
    responses.set('accounts', [ok(source)]);
    responses.set('categories', [ok({ id: CAT, type: 'expense' })]);
    const form = ordinary(); form.set('operation_id', OP); form.set('operation_role', 'movement');
    expect(await createTransaction(null, form)).toBeNull();
    expect(writes[0].data).not.toHaveProperty('operation_id');
    expect(writes[0].data).not.toHaveProperty('operation_role');
  });
  it('rejects an archived remembered account without saving', async () => {
    responses.set('accounts', [ok({ ...source, is_archived: true })]);
    responses.set('categories', [ok({ id: CAT, type: 'expense' })]);
    expect((await createTransaction(null, ordinary()))?.error).toBeTruthy();
    expect(writes).toHaveLength(0);
  });
  it('rejects an owned account paired with an inaccessible category and unauthenticated reads', async () => {
    responses.set('accounts', [ok(source)]); responses.set('categories', [ok(null)]);
    expect((await createTransaction(null, ordinary()))?.error).toBeTruthy();
    expect(writes).toHaveLength(0);
    getUser.mockResolvedValueOnce({ data: { user: null } });
    await expect(getTransactionOperation(OP)).rejects.toThrow();
  });

});

describe('movement mock edge cases', () => {
  it('keeps same-bank withdrawal fees separate and supports free cross-bank withdrawals', async () => {
    responses.set('accounts', [ok(source), ok(source), ok(cash)]);
    responses.set('categories', [ok({ id: CAT, type: 'expense' })]);
    expect(await createWithdrawal(null, withdrawal({ category_id: CAT, fee: '2' }))).toBeNull();
    expect(posted()).toHaveLength(3);
    expect(posted().filter(row => row.operation_role === 'fee')).toMatchObject([{ account_id: A, amount: 2 }]);
    writes.length = 0;
    responses.set('accounts', [ok(source), ok(bank), ok(cash)]);
    expect(await createWithdrawal(null, withdrawal({ withdrawal_bank_account_id: B }))).toBeNull();
    expect(posted()).toHaveLength(4);
    expect(posted().every(row => row.operation_role === 'movement')).toBe(true);
  });

  it('returns a recoverable form error when creating the cash wallet fails', async () => {
    responses.set('accounts', [ok(source), ok(source), ok(null), { data: null, error: { message: 'Mock cash creation failure' } }]);
    expect((await createWithdrawal(null, withdrawal()))?.error).toBeTruthy();
    expect(writes.filter(write => write.table === 'transactions')).toHaveLength(0);
  });

  it('returns an insertion error without attempting separate partial posting writes', async () => {
    responses.set('accounts', [ok([source, bank])]);
    responses.set('transactions', [{ data: null, error: { code: '23514', message: 'Mock batch rejected' } }]);
    expect((await createTransfer(null, transfer()))?.error).toBeTruthy();
    expect(writes).toHaveLength(1);
    expect(posted()).toHaveLength(2);
  });
});
