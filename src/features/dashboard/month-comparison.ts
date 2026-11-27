export interface MonthComparisonRow {
  period: string;
  currency_code: string;
  type: 'income' | 'expense';
  category_id: string | null;
  category_name: string | null;
  amount: number | string;
}

export function compareAmount(current: number, previous: number) {
  const delta = Math.round((current - previous) * 100) / 100;
  return { current, previous, delta, percent: previous === 0 ? null : delta / previous * 100 };
}

export function buildMonthComparison(month: string, rows: MonthComparisonRow[]) {
  const currencies = [...new Set(rows.map((row) => row.currency_code))].sort();
  return currencies.map((currency) => {
    const selected = rows.filter((row) => row.currency_code === currency);
    const sum = (type: 'income' | 'expense', current: boolean) => selected
      .filter((row) => row.type === type && (row.period.slice(0, 7) === month) === current)
      .reduce((total, row) => total + Math.round(Number(row.amount) * 100), 0) / 100;
    const categories = new Map<string | null, { id: string | null; name: string | null; current: number; previous: number }>();
    for (const row of selected) {
      if (row.type !== 'expense') continue;
      const category = categories.get(row.category_id) ?? { id: row.category_id, name: row.category_name, current: 0, previous: 0 };
      if (row.period.slice(0, 7) === month) category.current += Number(row.amount);
      else category.previous += Number(row.amount);
      categories.set(row.category_id, category);
    }
    const largestIncrease = [...categories.values()]
      .map((category) => ({ ...category, delta: Math.round((category.current - category.previous) * 100) / 100 }))
      .filter((category) => category.delta > 0)
      .sort((a, b) => b.delta - a.delta || (a.id ?? '').localeCompare(b.id ?? ''))[0] ?? null;
    return {
      currency,
      income: compareAmount(sum('income', true), sum('income', false)),
      expense: compareAmount(sum('expense', true), sum('expense', false)),
      largestIncrease,
    };
  });
}
