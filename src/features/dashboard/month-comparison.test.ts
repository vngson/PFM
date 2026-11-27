import { describe, expect, it } from 'vitest';
import { buildMonthComparison, compareAmount, type MonthComparisonRow } from './month-comparison';

const row = (period: string, type: 'income' | 'expense', amount: number, category_id: string | null = 'food', currency_code = 'VND'): MonthComparisonRow => ({ period, type, amount, category_id, currency_code, category_name: category_id });

describe('month comparison', () => {
  it('compares per currency and identifies the largest increase', () => {
    const result = buildMonthComparison('2026-08', [
      row('2026-07-01', 'income', 1000), row('2026-08-01', 'income', 1200),
      row('2026-07-01', 'expense', 100), row('2026-08-01', 'expense', 160),
      row('2026-07-01', 'expense', 10, 'fuel'), row('2026-08-01', 'expense', 30, 'fuel'),
      row('2026-08-01', 'expense', 20, null, 'USD'),
    ]);
    const vnd = result.find((item) => item.currency === 'VND')!;
    expect(vnd.income).toEqual({ current: 1200, previous: 1000, delta: 200, percent: 20 });
    expect(vnd.expense.current).toBe(190);
    expect(vnd.largestIncrease).toMatchObject({ id: 'food', delta: 60 });
    expect(result.find((item) => item.currency === 'USD')!.expense.current).toBe(20);
  });

  it('does not invent a percentage or category increase when there is no baseline', () => {
    expect(compareAmount(100, 0)).toEqual({ current: 100, previous: 0, delta: 100, percent: null });
    expect(compareAmount(0, 0).percent).toBeNull();
    expect(buildMonthComparison('2026-08', [])).toEqual([]);
    expect(buildMonthComparison('2026-08', [row('2026-07-01', 'expense', 100), row('2026-08-01', 'expense', 20)])[0].largestIncrease).toBeNull();
  });

  it('handles January/year boundaries and uncategorized spending', () => {
    const [result] = buildMonthComparison('2027-01', [row('2026-12-01', 'expense', 20, null), row('2027-01-01', 'expense', 50, null)]);
    expect(result.expense.delta).toBe(30);
    expect(result.largestIncrease).toMatchObject({ id: null, delta: 30 });
  });
  it('does not report a change caused only by binary decimal rounding', () => {
    const [result] = buildMonthComparison('2026-08', [row('2026-08-01','income',0.1,'one'),row('2026-08-01','income',0.2,'two'),row('2026-07-01','income',0.3,'one')]);
    expect(result.income).toEqual({ current: 0.3, previous: 0.3, delta: 0, percent: 0 });
  });

});
