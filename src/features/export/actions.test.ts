import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import ExcelJS from 'exceljs';

const { query, getUser } = vi.hoisted(() => {
  const query: Record<string, ReturnType<typeof vi.fn> | unknown> = {};
  for (const method of ['select', 'eq', 'order']) query[method] = vi.fn().mockReturnValue(query);
  return { query, getUser: vi.fn() };
});
vi.mock('@/lib/supabase/server', () => ({ createClient: async () => ({
  auth: { getUser },
  from: () => query,
}) }));
import { exportAccounts, exportCategories, exportTransactions } from './actions';
import * as m from '@/paraglide/messages';
import { setLocale } from '@/paraglide/runtime';

beforeEach(() => {
  setLocale('vi', { reload: false });
  vi.clearAllMocks();
  getUser.mockResolvedValue({ data: { user: { id: 'owner' } } });
  Object.assign(query, { error: null, data: [] });
});
afterEach(() => {
  vi.useRealTimers();
  setLocale('vi', { reload: false });
});

describe('operation CSV export', () => {
  it('preserves grouping metadata and both supported joined-relation shapes', async () => {
    Object.assign(query, { error: null, data: [
      { occurred_at: '2026-11-27', type: 'expense', amount: 100, note: 'Transfer', operation_id: 'group-one', operation_kind: 'transfer', operation_role: 'movement', account: { name: 'Bank A', currency_code: 'VND' }, category: null },
      { occurred_at: '2026-11-27', type: 'expense', amount: 3, note: 'Fee', operation_id: 'group-one', operation_kind: 'transfer', operation_role: 'fee', account: [{ name: 'Bank A', currency_code: 'VND' }], category: [{ name: 'Bank fees' }] },
    ] });
    const result = await exportTransactions();
    expect(result.content).toContain(m.csv_txn_col_operation());
    expect(result.content).toContain('group-one');
    expect(result.content).toContain('movement');
    expect(result.content).toContain('fee');
    expect(result.content).toContain('Bank A');
    expect(result.content).toContain('Bank fees');
    expect(query.eq).toHaveBeenCalledWith('user_id', 'owner');
  });
});

describe('Excel export actions', () => {
  it('keeps transaction amounts and operation metadata, localizes type and treats movements neutrally', async () => {
    Object.assign(query, { data: [
      { occurred_at: '2026-12-03', type: 'expense', amount: 2000, operation_id: 'group-one', operation_kind: 'withdrawal', operation_role: 'movement', account: { name: 'Bank', currency_code: 'VND' }, category: null },
      { occurred_at: '2026-12-03', type: 'expense', amount: 1.25, operation_id: 'group-one', operation_kind: 'withdrawal', operation_role: 'fee', account: [{ name: 'Bank', currency_code: 'VND' }], category: [{ name: 'ATM' }] },
    ] });
    const result = await exportTransactions('xlsx');
    expect(result.filename).toMatch(/^transactions-\d{4}-\d{2}-\d{2}_\d{2}-\d{2}-\d{2}\.xlsx$/);
    expect(result.format).toBe('xlsx');
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(Uint8Array.from(Buffer.from(result.content, 'base64')).buffer);
    const sheet = workbook.worksheets[0]!;
    expect(sheet.getCell('B6').value).toBe(m.csv_type_expense());
    expect(sheet.getCell('C6').value).toBe(2000);
    expect(sheet.getCell('C7').value).toBe(1.25);
    expect(sheet.getCell('H6').value).toBe('group-one');
    expect(sheet.getCell('I6').value).toBe('Rút tiền');
    expect(sheet.getCell('J6').value).toBe('Luân chuyển');
    expect(sheet.getCell('J7').value).toBe('Phí giao dịch');
    expect(sheet.getCell('C6').font.color?.argb).toBe('FF44251F');
    expect(sheet.getCell('C7').font.color?.argb).toBe('FF8E3632');
    expect(query.eq).toHaveBeenCalledWith('user_id', 'owner');
  });

  it.each([
    ['vi', 'Chuyển tiền', 'Luân chuyển'],
    ['en', 'Transfer', 'Internal movement'],
  ] as const)('exports operation labels in %s while CSV retains its codes', async (locale, kind, role) => {
    setLocale(locale, { reload: false });
    Object.assign(query, { data: [
      { occurred_at: '2026-12-03', type: 'expense', amount: 100, operation_id: 'group-one', operation_kind: 'transfer', operation_role: 'movement', account: { name: 'Bank', currency_code: 'VND' }, category: null },
    ] });
    const result = await exportTransactions('xlsx');
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(Uint8Array.from(Buffer.from(result.content, 'base64')).buffer);
    expect(workbook.worksheets[0]!.getCell('I6').value).toBe(kind);
    expect(workbook.worksheets[0]!.getCell('J6').value).toBe(role);
    const csv = await exportTransactions('csv');
    expect(csv.content).toContain(',transfer,movement');
  });

  it('preserves account numbers and category colors', async () => {
    Object.assign(query, { data: [{ name: 'Ví', type: 'cash', currency_code: 'VND', initial_balance: 0, current_balance: -1234.56, is_archived: false }] });
    const account = await exportAccounts('xlsx');
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(Uint8Array.from(Buffer.from(account.content, 'base64')).buffer);
    expect(workbook.worksheets[0]!.getCell('B6').value).toBe(m.accounts_type_cash());
    expect(workbook.worksheets[0]!.getCell('D6').value).toBe(0);
    expect(workbook.worksheets[0]!.getCell('E6').value).toBe(-1234.56);

    Object.assign(query, { data: [{ name: 'Ăn uống', type: 'expense', icon_name: 'Utensils', color: '#ef4444', is_default: true }] });
    const category = await exportCategories('xlsx');
    await workbook.xlsx.load(Uint8Array.from(Buffer.from(category.content, 'base64')).buffer);
    expect(workbook.worksheets[0]!.getCell('D6').value).toBe('#ef4444');
    expect(workbook.worksheets[0]!.getCell('D6').fill).toMatchObject({ fgColor: { argb: 'FFEF4444' } });
    expect(query.eq).toHaveBeenCalledWith('user_id', 'owner');
  });

  it.each([exportTransactions, exportAccounts, exportCategories])('rejects unauthenticated exports', async (action) => {
    getUser.mockResolvedValue({ data: { user: null } });
    await expect(action('xlsx')).rejects.toThrow('Unauthorized');
    expect(query.select).not.toHaveBeenCalled();
  });

  it('propagates query failures and rejects unsupported formats', async () => {
    Object.assign(query, { error: { message: 'Query failed' } });
    await expect(exportTransactions('xlsx')).rejects.toThrow('Query failed');
    Object.assign(query, { error: null });
    // @ts-expect-error Server actions must also reject untyped client input.
    await expect(exportTransactions('pdf')).rejects.toThrow('Invalid export format');
  });
});

it('adds Vietnam local time to filenames across the UTC date boundary', async () => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-12-03T17:00:01Z'));
  expect((await exportTransactions('csv')).filename).toBe('transactions-2026-12-04_00-00-01.csv');
  vi.setSystemTime(new Date('2026-12-03T17:00:02Z'));
  expect((await exportAccounts('csv')).filename).toBe('accounts-2026-12-04_00-00-02.csv');
  expect((await exportCategories('csv')).filename).toBe('categories-2026-12-04_00-00-02.csv');
});
