import type { TransactionType } from '@/types/database';

interface ReportingCategory { name: string; withdrawal_fee?: number | null }

interface ReportingTransaction {
  type: TransactionType;
  note?: string | null;
  category?: ReportingCategory | ReportingCategory[] | null;
}

/** The existing ledger stores internal movements as debit/credit rows for balance triggers. */
export function reportingType(row: ReportingTransaction): TransactionType {
  if (row.type === 'transfer') return 'transfer';
  const category = Array.isArray(row.category) ? row.category[0] : row.category;
  // Fees remain expenses even when the user's note mentions a withdrawal.
  if (category?.withdrawal_fee != null) return row.type;
  const name = category?.name.trim().toLocaleLowerCase('vi');
  if (
    (row.type === 'expense' && (name === 'rút tiền atm' || name === 'chuyển tiền')) ||
    (row.type === 'income' && name === 'nhận tiền atm')
  ) return 'transfer';

  // shortcut: legacy movements rely on generated notes/categories; migrate to
  // explicit movement metadata before changing these identifiers.
  if (!category) {
    const note = row.note ?? '';
    if (/^Chuyển tiền(?::|$)/.test(note)) return 'transfer';
    if (row.type === 'income' && /(?:^Rút tiền mặt | — Rút )[\d.,]+$/.test(note)) {
      return 'transfer';
    }
  }
  return row.type;
}
