'use client';

import { useId, useState, useTransition, type FormEvent } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { ChevronDown } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { parseTransactionFilters, hasTransactionFilters } from './filters';
import * as m from '@/paraglide/messages';

interface AdvancedFiltersProps {
  accounts: { id: string; name: string; currency_code: string }[];
  categories: { id: string; name: string; type: 'income' | 'expense' }[];
}

export function AdvancedFilters(props: AdvancedFiltersProps) {
  const searchParams = useSearchParams();
  return <FilterForm key={searchParams.toString()} {...props} />;
}

function FilterForm({ accounts, categories }: AdvancedFiltersProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const filters = parseTransactionFilters(Object.fromEntries(searchParams));
  const [start, setStart] = useState(filters.start ?? '');
  const [end, setEnd] = useState(filters.end ?? '');
  const [min, setMin] = useState(filters.min?.toString() ?? '');
  const [max, setMax] = useState(filters.max?.toString() ?? '');
  const [pending, startTransition] = useTransition();
  const [expanded, setExpanded] = useState(hasTransactionFilters(filters));
  const formId = useId();
  const count = Object.values(filters).filter((value) => value !== undefined).length;
  const rawType = searchParams.get('type');
  const type = rawType === 'income' || rawType === 'expense' ? rawType : null;
  const selectClass = 'h-10 w-full min-w-0 rounded-lg border border-border bg-background px-3 text-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring';
  const labelClass = 'flex min-w-0 flex-col gap-1.5 text-sm font-medium';

  function apply(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const params = new URLSearchParams(window.location.search);
    for (const [key, value] of new FormData(event.currentTarget)) {
      if (typeof value === 'string' && value) params.set(key, value);
      else params.delete(key);
    }
    params.delete('before');
    params.delete('page');
    startTransition(() => router.push(`?${params}`, { scroll: false }));
  }

  function clear() {
    const params = new URLSearchParams();
    const month = searchParams.get('month');
    if (month) params.set('month', month);
    startTransition(() => router.push(`?${params}`, { scroll: false }));
  }

  return (
    <>
      <Button
        type="button"
        variant="outline"
        aria-expanded={expanded}
        aria-controls={formId}
        onClick={() => setExpanded(!expanded)}
        className="justify-start"
      >
        <ChevronDown aria-hidden="true" className={`size-4 ${expanded ? 'rotate-180' : ''}`} />
        {m.transactions_advanced_filters()}{count > 0 ? ` (${count})` : ''}
      </Button>
      <form id={formId} hidden={!expanded} onSubmit={apply} className="space-y-4 rounded-xl border border-border bg-card p-4 lg:col-span-3" aria-busy={pending}>
        <fieldset disabled={pending} className="grid min-w-0 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <label className={labelClass}>
            {m.transactions_form_account_label()}
            <select name="account" defaultValue={filters.account_id ?? ''} className={selectClass}>
              <option value="">{m.transactions_filter_all_chip()}</option>
              {accounts.map((account) => <option key={account.id} value={account.id}>{account.name} ({account.currency_code})</option>)}
            </select>
          </label>
          <label className={labelClass}>
            {m.transactions_form_category_label()}
            <select name="category" defaultValue={filters.category_id ?? ''} className={selectClass}>
              <option value="">{m.transactions_filter_all_chip()}</option>
              <option value="none">{m.transactions_no_category()}</option>
              {categories.filter((category) => !type || category.type === type || category.id === filters.category_id).map((category) => (
                <option key={category.id} value={category.id}>{category.name} · {category.type === 'income' ? m.transactions_type_income() : m.transactions_type_expense()}</option>
              ))}
            </select>
          </label>
          <label className={labelClass}>
            {m.dashboard_currency_label()}
            <select name="currency" defaultValue={filters.currency ?? ''} className={selectClass}>
              <option value="">{m.transactions_filter_all_chip()}</option>
              {[...new Set(accounts.map((account) => account.currency_code))].sort().map((code) => <option key={code} value={code}>{code}</option>)}
            </select>
          </label>
          <label className={labelClass}>
            {m.transactions_filter_start()}
            <Input name="start" type="date" value={start} onChange={(event) => setStart(event.target.value)} max={end || '9999-12-31'} min="0001-01-01" />
          </label>
          <label className={labelClass}>
            {m.transactions_filter_end()}
            <Input name="end" type="date" value={end} onChange={(event) => setEnd(event.target.value)} min={start || '0001-01-01'} max="9999-12-31" />
          </label>
          <div className="grid min-w-0 grid-cols-2 gap-3">
            <label className={labelClass}>
              {m.transactions_filter_min()}
              <Input name="min" type="number" inputMode="decimal" min="0" max={max || Number.MAX_SAFE_INTEGER} step="0.01" value={min} onChange={(event) => setMin(event.target.value)} />
            </label>
            <label className={labelClass}>
              {m.transactions_filter_max()}
              <Input name="max" type="number" inputMode="decimal" min={min || '0'} max={Number.MAX_SAFE_INTEGER} step="0.01" value={max} onChange={(event) => setMax(event.target.value)} />
            </label>
          </div>
          <label className={labelClass}>
            {m.transactions_filter_scope()}
            <select name="scope" defaultValue={filters.scope ?? ''} className={selectClass}>
              <option value="">{m.transactions_filter_all_chip()}</option>
              <option value="actual">{m.transactions_scope_actual()}</option>
              <option value="internal">{m.transactions_scope_internal()}</option>
            </select>
          </label>
        </fieldset>
        <p className="text-xs text-muted-foreground">{m.transactions_filter_hint()}</p>
        <div className="flex flex-wrap gap-2">
          <Button type="submit" disabled={pending}>{pending ? m.transactions_filter_applying() : m.transactions_filter_apply()}</Button>
          <Button type="button" variant="outline" disabled={pending} onClick={clear}>{m.transactions_filter_reset()}</Button>
        </div>
      </form>
    </>
  );
}
