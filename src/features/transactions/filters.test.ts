import { describe, expect, it } from 'vitest';
import { hasTransactionFilters, parseTransactionFilters, parseTransactionType } from './filters';

describe('transaction filters', () => {
  it('accepts every type offered by the filter chips, including transfers', () => {
    for (const type of ['income', 'expense', 'transfer']) expect(parseTransactionType(type)).toBe(type);
    for (const type of [undefined, 'all', 'invalid']) expect(parseTransactionType(type)).toBeUndefined();
  });
  it('parses combined filters, including a zero amount', () => {
    const filters = parseTransactionFilters({
      account: '550e8400-e29b-41d4-a716-446655440000',
      category: '550e8400-e29b-41d4-a716-446655440001',
      start: '2026-01-01', end: '2026-11-27', min: '0', max: '1234.50', currency: 'VND',
    });
    expect(filters).toEqual({
      account_id: '550e8400-e29b-41d4-a716-446655440000',
      category_id: '550e8400-e29b-41d4-a716-446655440001',
      start: '2026-01-01', end: '2026-11-27', min: 0, max: 1234.5, currency: 'VND',
    });
    expect(hasTransactionFilters(filters)).toBe(true);
  });

  it('ignores malformed URL values and impossible dates', () => {
    const filters = parseTransactionFilters({
      account: 'bad-id', category: 'bad-id', start: '2026-02-30', end: '2026-13-01',
      min: '-1', max: 'Infinity', currency: 'VND,USD',
    });
    expect(hasTransactionFilters(filters)).toBe(false);
    for (const value of ['1e5', '1,000', '12.345', '9007199254740992', ' ']) {
      expect(parseTransactionFilters({ min: value }).min).toBeUndefined();
    }
  });

  it('normalizes reversed ranges from manually edited URLs', () => {
    expect(parseTransactionFilters({ start: '2026-12-31', end: '2026-01-01', min: '20', max: '10' }))
      .toMatchObject({ start: '2026-01-01', end: '2026-12-31', min: 10, max: 20 });
  });

  it('supports one-sided ranges and valid leap days', () => {
    expect(parseTransactionFilters({ start: '2024-02-29', max: '0' }))
      .toMatchObject({ start: '2024-02-29', end: undefined, min: undefined, max: 0 });
    expect(parseTransactionFilters({ start: '2025-02-29' }).start).toBeUndefined();
    expect(hasTransactionFilters(parseTransactionFilters({}))).toBe(false);
  });
  it('parses cash flow scope and the uncategorized drill-down', () => {
    expect(parseTransactionFilters({ scope: 'actual', category: 'none' })).toMatchObject({ scope: 'actual', category_id: 'none' });
    expect(parseTransactionFilters({ scope: 'internal' }).scope).toBe('internal');
    expect(parseTransactionFilters({ scope: 'invalid' }).scope).toBeUndefined();
  });

});
