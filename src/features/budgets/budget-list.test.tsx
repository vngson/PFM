import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it, vi } from 'vitest';
vi.mock('./budget-form', () => ({ BudgetForm: () => null }));
vi.mock('./actions', () => ({ deleteBudget: vi.fn() }));
import { BudgetList } from './budget-list';
import type { BudgetWithSpent } from './actions';
import * as m from '@/paraglide/messages';
const render = (spent: number) => renderToStaticMarkup(createElement(BudgetList, {
  categories: [], budgets: [{ id: '1', category_id: 'category', period_month: '2026-12-01', amount: 1000, spent, category: { name: 'Food', icon_name: 'Wallet' } } as BudgetWithSpent],
}));
it('does not label rounded-up spending below the limit as over budget', () => {
  const html = render(996);
  expect(html).toContain(m.budgets_status_warning());
  expect(html).not.toContain(m.budgets_status_over());
  expect(html).toContain('aria-valuenow="99.6"');
  expect(html).toContain('aria-label="Food"');
});
it('distinguishes fully used limits from a real overspend', () => {
  expect(render(1000)).toContain(m.budgets_status_full());
  expect(render(1000)).not.toContain(m.budgets_status_over());
  expect(render(1000.1)).toContain(m.budgets_status_over());
  expect(render(1000.1)).not.toContain(m.budgets_card_over_pct({ pct: 0 }));
});
