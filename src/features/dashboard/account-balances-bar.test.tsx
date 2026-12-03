import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it, vi } from 'vitest';
import { AccountBalances } from './account-balances-bar';
import type { AccountBalanceItem } from './chart-actions';

vi.mock('@/paraglide/runtime', () => ({ getLocale: () => 'en' }));
vi.mock('@/paraglide/messages', () => ({
  chart_balance_total: ({ code }: { code: string }) => `Total (${code})`,
}));
vi.mock('@/features/categories/icon-catalog', () => ({ getIcon: () => () => null }));

it('scales balances inside each currency group and preserves cents', () => {
  const data = [
    { id: '1', name: 'Dong', currency_code: 'VND', current_balance: 100000 },
    { id: '2', name: 'Dollar', currency_code: 'USD', current_balance: 1000.5 },
    { id: '3', name: 'Half', currency_code: 'USD', current_balance: 500.25 },
  ] as AccountBalanceItem[];
  const html = renderToStaticMarkup(createElement(AccountBalances, { data }));
  expect(html.match(/width:100%/g)).toHaveLength(2);
  expect(html).toContain('width:50%');
  expect(html).toContain('$1,000.50');
  expect(html).toContain('aria-label="USD"');
  expect(html).toContain('aria-label="VND"');
  expect(html).not.toContain('role="progressbar"');
});

it('handles sub-unit negative balances and zero-only accounts without invalid widths', () => {
  const data = [
    { id: '1', name: 'Cents', currency_code: 'USD', current_balance: -0.49 },
    { id: '2', name: 'Zero', currency_code: 'VND', current_balance: 0 },
  ] as AccountBalanceItem[];
  const html = renderToStaticMarkup(createElement(AccountBalances, { data }));
  expect(html).toContain('-$0.49');
  expect(html).toContain('width:100%');
  expect(html).toContain('width:0%');
  expect(html).not.toMatch(/NaN|Infinity/);
});
