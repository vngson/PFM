import { expect, it } from 'vitest';
import { buildRecurringOccurrences, type CalendarRule } from './calendar';

const rule: CalendarRule = {
  id: 'rule', type: 'expense', amount: 100, note: null, is_active: true,
  frequency: 'daily', interval_days: null, start_date: '2020-01-01', end_date: null,
  account: { id: 'account', name: 'Cash', currency_code: 'VND', color: null }, category: null,
};

it('jumps long-running daily rules to the viewed month without truncating the calendar', () => {
  const occurrences = buildRecurringOccurrences([rule], '2026-10');
  expect(occurrences).toHaveLength(31);
  expect(occurrences[0]?.date).toBe('2026-10-01');
  expect(occurrences.at(-1)?.date).toBe('2026-10-31');
  expect(buildRecurringOccurrences([rule], '2028-02')).toHaveLength(29);
});

it('keeps the phase of weekly and custom intervals when skipping past history', () => {
  const weekly = buildRecurringOccurrences([{ ...rule, frequency: 'weekly' }], '2026-10');
  expect(weekly.map((row) => row.date)).toEqual(['2026-10-07', '2026-10-14', '2026-10-21', '2026-10-28']);
  const custom = buildRecurringOccurrences([{ ...rule, start_date: '2026-09-25', frequency: 'every_n_days', interval_days: 30 }], '2026-10');
  expect(custom.map((row) => row.date)).toEqual(['2026-10-25']);
});

it('respects paused rules, start/end dates, and changes to the source rules', () => {
  expect(buildRecurringOccurrences([{ ...rule, is_active: false }], '2026-10')).toEqual([]);
  expect(buildRecurringOccurrences([{ ...rule, start_date: '2026-11-01' }], '2026-10')).toEqual([]);
  const limited = { ...rule, start_date: '2026-10-01', end_date: '2026-10-02' };
  expect(buildRecurringOccurrences([limited], '2026-10')).toHaveLength(2);
  expect(buildRecurringOccurrences([{ ...limited, amount: 200 }], '2026-10')[0]?.rule.amount).toBe(200);
  expect(buildRecurringOccurrences([limited], '2026-11')).toEqual([]);
});

it('supports monthly/yearly rules and rejects invalid viewed months', () => {
  const monthly = { ...rule, frequency: 'monthly' as const, start_date: '2025-01-10' };
  expect(buildRecurringOccurrences([monthly], '2026-10').map((row) => row.date)).toEqual(['2026-10-10']);
  expect(buildRecurringOccurrences([{ ...monthly, frequency: 'yearly', start_date: '2020-10-10' }], '2026-10')).toHaveLength(1);
  for (const month of ['2026-00', '2026-13', 'invalid']) {
    expect(buildRecurringOccurrences([rule], month)).toEqual([]);
  }
});
