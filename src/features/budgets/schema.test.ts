import { expect, it } from 'vitest';
import { budgetSchema } from './schema';
const schema = budgetSchema({ category_required: () => 'category', amount_required: () => 'required', amount_positive: () => 'positive', month_invalid: () => 'month' });
const input = { category_id: '30000000-0000-4000-8000-000000000001', amount: '0.49', period_month: '2026-12' };
it('accepts finite positive limits and real calendar months', () => {
  expect(schema.parse(input)).toEqual({ ...input, amount: 0.49, period_month: '2026-12-01' });
  for (const amount of ['Infinity', '1e309', '-1', '0', '']) expect(schema.safeParse({ ...input, amount }).success).toBe(false);
  for (const period_month of ['2026-00', '2026-13', '2026-99']) expect(schema.safeParse({ ...input, period_month }).success).toBe(false);
});
