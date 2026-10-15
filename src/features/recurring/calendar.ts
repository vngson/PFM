import { advanceDate, diffDays } from './frequency';
import type { RecurringTransaction } from '@/types/database';

export interface RecurringOccurrence {
  date: string;
  rule: Pick<RecurringTransaction, 'id' | 'type' | 'amount' | 'note' | 'is_active' | 'frequency'> & {
    account: { id: string; name: string; currency_code: string; color: string | null };
    category: { id: string; name: string; color: string; icon_name: string } | null;
  };
}

export type CalendarRule = RecurringOccurrence['rule'] &
  Pick<RecurringTransaction, 'start_date' | 'end_date' | 'interval_days'>;

/** Build the viewed month from the page's rules, without another network request. */
export function buildRecurringOccurrences(rules: CalendarRule[], month: string): RecurringOccurrence[] {
  const [year, monthNumber] = month.split('-').map(Number);
  if (!/^\d{4}-\d{2}$/.test(month) || !year || !monthNumber || monthNumber > 12) return [];
  const start = `${month}-01`;
  const end = `${month}-${new Date(Date.UTC(year, monthNumber, 0)).getUTCDate()}`;
  const occurrences: RecurringOccurrence[] = [];
  for (const rule of rules) {
    if (!rule.is_active || !rule.account || (rule.end_date && rule.end_date < start)) continue;
    let cursor = rule.start_date;
    // Jump fixed-day rules to the viewed month instead of walking years of history.
    const step = rule.frequency === 'daily' ? 1 : rule.frequency === 'weekly' ? 7
      : rule.frequency === 'every_n_days' ? Math.max(1, Math.min(365, rule.interval_days ?? 1)) : 0;
    if (step && cursor < start) {
      const date = new Date(`${cursor}T00:00:00Z`);
      date.setUTCDate(date.getUTCDate() + Math.ceil(diffDays(cursor, start) / step) * step);
      cursor = date.toISOString().slice(0, 10);
    }
    while (cursor <= end) {
      if (rule.end_date && cursor > rule.end_date) break;
      if (cursor >= start) occurrences.push({ date: cursor, rule });
      const next = advanceDate(cursor, rule.frequency, rule.interval_days);
      if (next <= cursor) break;
      cursor = next;
    }
  }
  return occurrences.sort((a, b) => a.date.localeCompare(b.date));
}
