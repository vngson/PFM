import { describe, expect, it } from 'vitest';
import { reportingType } from './reporting';

describe('reportingType', () => {
  it('excludes both sides of transfers and same/cross-bank ATM withdrawals', () => {
    for (const type of ['income', 'expense'] as const) {
      expect(reportingType({ type, note: 'Chuyển tiền' })).toBe('transfer');
      expect(reportingType({ type, note: 'Chuyển tiền: tiết kiệm' })).toBe('transfer');
    }
    for (const name of ['Rút tiền ATM', 'Chuyển tiền']) {
      expect(reportingType({ type: 'expense', category: { name } })).toBe('transfer');
    }
    expect(reportingType({ type: 'income', category: { name: 'Nhận tiền ATM' } })).toBe('transfer');
    expect(reportingType({ type: 'income', note: 'Rút tiền mặt 1.000.000' })).toBe('transfer');
    expect(reportingType({ type: 'income', note: 'Mua sắm — Rút 1.000.000' })).toBe('transfer');
    expect(reportingType({ type: 'transfer' })).toBe('transfer');
    expect(reportingType({ type: 'expense', category: [{ name: 'Rút tiền ATM' }] })).toBe('transfer');
  });

  it('keeps real income, expenses and ATM fees in reports', () => {
    expect(reportingType({ type: 'expense', note: 'Mua sắm' })).toBe('expense');
    expect(reportingType({ type: 'income', category: { name: 'Lương' } })).toBe('income');
    expect(reportingType({ type: 'expense', note: 'Chuyển tiền: phí', category: { name: 'Phí ATM', withdrawal_fee: 3300 } })).toBe('expense');
    expect(reportingType({ type: 'expense', note: 'Chuyển tiền cho cửa hàng', category: { name: 'Mua sắm' } })).toBe('expense');
  });
});
