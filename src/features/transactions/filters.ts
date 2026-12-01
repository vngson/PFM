import { z } from 'zod';

export type TransactionSearchParams = Record<string, string | undefined>;

const dateSchema = z.iso.date();
const uuidSchema = z.uuid();
const scopeSchema = z.enum(['actual', 'internal']);

export function parseTransactionType(value: string | undefined) {
  return z.enum(['income', 'expense', 'transfer']).safeParse(value).data;
}

function amount(value: string | undefined) {
  if (!value || !/^\d+(\.\d{1,2})?$/.test(value)) return undefined;
  const number = Number(value);
  return Number.isFinite(number) && number <= Number.MAX_SAFE_INTEGER ? number : undefined;
}

export function parseTransactionFilters(params: TransactionSearchParams) {
  let start = dateSchema.safeParse(params.start).data;
  let end = dateSchema.safeParse(params.end).data;
  let min = amount(params.min);
  let max = amount(params.max);
  if (start && end && start > end) [start, end] = [end, start];
  if (min !== undefined && max !== undefined && min > max) [min, max] = [max, min];

  return {
    scope: scopeSchema.safeParse(params.scope).data,
    account_id: uuidSchema.safeParse(params.account).data,
    category_id: params.category === 'none' ? 'none' : uuidSchema.safeParse(params.category).data,
    start,
    end,
    min,
    max,
    currency: params.currency && /^[A-Z]{3}$/.test(params.currency) ? params.currency : undefined,
  };
}

export function hasTransactionFilters(filters: ReturnType<typeof parseTransactionFilters>) {
  return Object.values(filters).some((value) => value !== undefined);
}
