import { describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';

vi.mock('@/lib/i18n/server-locale', () => ({ getServerLocale: async () => 'en' }));
import { AccountTxSection } from './account-tx-section';

type Row = Parameters<typeof AccountTxSection>[0]['transactions'][number];
const row: Row = {
  id: 'movement', occurred_at: '2026-12-01', amount: 1000000, note: 'DEMO-PERF',
  type: 'expense', operation_kind: 'transfer', operation_role: 'movement',
  category: null, account: { id: 'bank', name: 'Vietcombank' },
};
const render = async (transaction: Row) => renderToStaticMarkup(await AccountTxSection({
  transactions: [transaction], currencyCode: 'VND', nextBefore: undefined, hasMore: false,
}));

describe('account entry labels', () => {
  it('labels an outgoing internal transfer as Transfer while preserving its debit', async () => {
    const html = await render(row);
    expect(html).toContain('>Transfer<');
    expect(html).toContain('−');
    expect(html).toContain('1,000,000');
    expect(html).not.toContain('>Income<');
  });

  it('distinguishes withdrawals, legacy transfers, uncategorized expenses and fees', async () => {
    expect(await render({ ...row, operation_kind: 'withdrawal' })).toContain('>Withdrawal<');
    expect(await render({ ...row, type: 'transfer', operation_kind: null, operation_role: null })).toContain('>Transfer<');
    for (const operation_role of [null, 'fee'] as const) {
      expect(await render({ ...row, operation_kind: null, operation_role })).toContain('>Out<');
    }
    expect(await render({ ...row, type: 'income', operation_kind: null, operation_role: null })).toContain('>In<');
  });
});
