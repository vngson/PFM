import { expect, it, vi } from 'vitest';
import { formatCurrency, formatCurrencyCompact } from './format';

const locale = vi.hoisted(() => ({ value: 'vi' }));
vi.mock('@/paraglide/runtime', () => ({ getLocale: () => locale.value }));

it('preserves currency precision rather than rounding foreign balances to integers', () => {
  for (const code of ['VND', 'USD', 'EUR', 'JPY', 'KWD']) {
    expect(formatCurrency(1234.56, code, 'en')).toBe(
      new Intl.NumberFormat('en-US', { style: 'currency', currency: code }).format(1234.56),
    );
  }
  expect(formatCurrency(0.49, 'USD', 'en')).toBe('$0.49');
  expect(formatCurrency(-0.49, 'USD', 'en')).toBe('-$0.49');
});

it('uses the selected language for compact chart numbers', () => {
  locale.value = 'en';
  expect(formatCurrencyCompact(1_500_000, '')).toBe('1.5M');
  locale.value = 'vi';
  expect(formatCurrencyCompact(1_000_000, '')).toBe('1tr');
});

it('keeps distinct chart ticks and localizes fractional foreign amounts', () => {
  locale.value = 'vi';
  expect(formatCurrencyCompact(1050, '')).toBe('1,05k');
  expect(formatCurrencyCompact(1400, '')).toBe('1,4k');
  expect(formatCurrencyCompact(7_500_000, '')).toBe('7,5tr');
  expect(formatCurrencyCompact(0.2, '')).toBe('0,2');
  expect(formatCurrencyCompact(-0.01, '')).toBe('-0,01');
  expect(formatCurrencyCompact(0.02, '')).toBe('0,02');
  locale.value = 'en';
  expect(formatCurrencyCompact(0.01, '')).toBe('0.01');
  expect(formatCurrencyCompact(0.02, '')).toBe('0.02');
});
