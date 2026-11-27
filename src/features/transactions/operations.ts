import type { Transaction } from '@/types/database';

export const REPORTABLE_FILTER = 'operation_role.is.null,operation_role.eq.fee';

export function isReportableTransaction(row: Pick<Transaction, 'type' | 'operation_role'>) {
  return row.operation_role !== 'movement' && row.type !== 'transfer';
}

export function operationMetadata(kind: 'transfer' | 'withdrawal') {
  return { operation_id: crypto.randomUUID(), operation_kind: kind };
}

/** Tổng theo ngày và tiền tệ; bút toán nội bộ vẫn hiện nhưng không cộng vào thu/chi. */
export function groupTransactions<T extends Transaction & { account: { currency_code: string } }>(rows: T[]) {
  const groups = new Map<string, {
    date: string; rows: T[];
    byCurrency: Record<string, { count: number; income: number; expense: number }>;
  }>();
  for (const row of rows) {
    const date = row.occurred_at.slice(0, 10);
    const group = groups.get(date) ?? { date, rows: [], byCurrency: {} };
    group.rows.push(row);
    const summary = group.byCurrency[row.account.currency_code] ?? { count: 0, income: 0, expense: 0 };
    summary.count += 1;
    if (isReportableTransaction(row)) {
      if (row.type === 'income') summary.income += Number(row.amount);
      else if (row.type === 'expense') summary.expense += Number(row.amount);
    }
    group.byCurrency[row.account.currency_code] = summary;
    groups.set(date, group);
  }
  return [...groups.values()].sort((a, b) => b.date.localeCompare(a.date));
}

type OperationEntry = Pick<Transaction, 'type' | 'amount' | 'operation_role'> & {
  account: { id: string; name: string; currency_code: string };
};

export function summarizeOperation(rows: OperationEntry[]) {
  const movements = rows.filter((row) => row.operation_role === 'movement');
  const accounts = new Map<string, { name: string; net: number }>();
  for (const row of movements) {
    const account = accounts.get(row.account.id) ?? { name: row.account.name, net: 0 };
    account.net += (row.type === 'income' ? 1 : -1) * Number(row.amount);
    accounts.set(row.account.id, account);
  }
  return {
    currency: rows[0]?.account.currency_code ?? 'VND',
    amount: Number(movements[0]?.amount ?? 0),
    fee: rows.filter((row) => row.operation_role === 'fee').reduce((total, row) => total + Number(row.amount), 0),
    from: [...accounts.values()].filter((account) => account.net < 0).map((account) => account.name).join(', '),
    to: [...accounts.values()].filter((account) => account.net > 0).map((account) => account.name).join(', '),
  };
}
