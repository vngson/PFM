import { describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
const { getMonthComparison } = vi.hoisted(() => ({ getMonthComparison: vi.fn() }));
vi.mock('./chart-actions', () => ({ getMonthComparison }));
vi.mock('@/lib/i18n/server-locale', () => ({ getServerLocale: async () => 'vi' }));
import { MonthInsights } from './month-insights';
import { buildMonthComparison } from './month-comparison';
import * as m from '@/paraglide/messages';

describe('monthly insight drill-down', () => {
  it('links to actual spending and uncategorized entries without inventing a baseline percentage', async () => {
    getMonthComparison.mockResolvedValue(buildMonthComparison('2026-11', [{ period: '2026-11-01', currency_code: 'USD', type: 'expense', category_id: null, category_name: null, amount: '12.50' }]));
    const html = renderToStaticMarkup(await MonthInsights({ month: '2026-11' }));
    expect(html).toContain('scope=actual');
    expect(html).toContain('category=none');
    expect(html).toContain('currency=USD');
    expect(html).toContain(m.insights_no_baseline());
    expect(html).not.toMatch(/NaN|Infinity/);
  });
  it('shows the empty state for two months with no cash flow', async () => {
    getMonthComparison.mockResolvedValue([]);
    const html = renderToStaticMarkup(await MonthInsights({ month: '2026-11' }));
    expect(html).toContain(m.insights_empty());
  });
});
