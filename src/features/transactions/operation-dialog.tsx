'use client';

import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { formatCurrency } from '@/lib/format';
import type { Transaction } from '@/types/database';
import { summarizeOperation } from './operations';
import { getTransactionOperation, type TransactionListResult } from './actions';
import * as m from '@/paraglide/messages';

export function OperationDialog({ transaction, onClose }: { transaction: Transaction | null; onClose: () => void }) {
  const [result, setResult] = useState<{ rows: TransactionListResult['rows']; error?: string } | null>(null);
  const [retry, setRetry] = useState(0);
  const id = transaction?.operation_id;
  useEffect(() => {
    if (!id) return;
    let cancelled = false;
    getTransactionOperation(id).then((rows) => {
      if (!cancelled) setResult({ rows });
    }).catch((error) => {
      if (!cancelled) setResult({ rows: [], error: error instanceof Error ? error.message : m.transactions_operation_load_error() });
    });
    return () => { cancelled = true; };
  }, [id, retry]);
  const rows = result?.rows ?? [];
  const { currency, amount, fee, from, to } = summarizeOperation(rows);
  return <Dialog open={!!id} onOpenChange={(open) => { if (!open) onClose(); }}>
    <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-xl">
      <DialogHeader>
        <DialogTitle>{transaction?.operation_kind === 'withdrawal' ? m.transactions_operation_withdrawal() : m.transfer_form_title()}</DialogTitle>
        <DialogDescription>{m.transactions_operation_explanation()}</DialogDescription>
      </DialogHeader>
      {!result ? <p role="status" className="py-4 text-sm">{m.transactions_operation_loading()}</p> : result.error ? <div className="space-y-3">
        <p role="alert" className="text-sm text-destructive">{result.error}</p>
        <Button type="button" variant="outline" onClick={() => { setResult(null); setRetry((value) => value + 1); }}>{m.transactions_operation_retry()}</Button>
      </div> : rows.length === 0 ? <p className="text-sm">{m.transactions_empty_title()}</p> : <div className="space-y-4">
        <p className="text-sm font-bold">{m.transactions_operation_path({ from, to })}</p>
        <dl className="grid grid-cols-2 gap-4 border-b border-border pb-4 text-sm">
          <div><dt className="text-muted-foreground">{m.transactions_operation_amount()}</dt><dd className="mt-1 font-bold tabular-nums">{formatCurrency(Number(amount), currency)}</dd></div>
          <div><dt className="text-muted-foreground">{m.transactions_operation_fee()}</dt><dd className="mt-1 font-bold tabular-nums">{formatCurrency(fee, currency)}</dd></div>
        </dl>
        <ul className="space-y-3">
          {rows.map((row) => <li key={row.id} className="rounded-xl border border-border p-3">
            <div className="flex items-start justify-between gap-3 text-sm">
              <div className="min-w-0"><p className="font-bold">{row.account.name}</p><p className="mt-1 text-xs text-muted-foreground">{row.operation_role === 'fee' ? m.transactions_operation_fee() : m.transactions_operation_movement()} · {row.occurred_at}</p></div>
              <span className="shrink-0 font-bold tabular-nums">{row.type === 'income' ? '+' : '−'} {formatCurrency(row.amount, row.account.currency_code)}</span>
            </div>
            {row.note && <p className="mt-2 break-words text-sm text-muted-foreground">{row.note}</p>}
          </li>)}
        </ul>
      </div>}
    </DialogContent>
  </Dialog>;
}
