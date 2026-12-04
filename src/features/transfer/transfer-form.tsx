'use client';

// TransferForm: dialog chuyển tiền giữa 2 account của cùng user.
// Submit tạo 2 transactions (expense từ from + income vào to).
//
// UX:
// - User chọn From account và To account (cash/bank đều OK, trừ cash → cash).
// - Nhập amount, DatePicker mặc định hôm nay, note optional.
// - Validation: from !== to (server), cash → cash (server), amount > 0.
// - Khi chọn from = account X, dropdown "to" hiển thị tất cả account khác X.
import { useEffect, useMemo, useState } from 'react';
import { ArrowLeftRight } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { useFormErrorFocus } from '@/lib/hooks/use-form-error-focus';
import { submitPreservingValues } from '@/lib/form-submit';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { DatePicker } from '@/components/ui/date-picker';
import { Alert, AlertDescription } from '@/components/ui/alert';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';

import { getIcon } from '@/features/categories/icon-catalog';
import { useDialogFormState } from '@/lib/hooks/use-dialog-form-state';
import { formatCurrency } from '@/lib/format';
import { todayIso } from '@/lib/date';
import { notify } from '@/lib/toast';
import type { Account, Category } from '@/types/database';
import { createTransfer, type ActionState } from './actions';
import * as m from '@/paraglide/messages';

const FIRST_ACCOUNT = '__first__';

const initialState: ActionState = null;

interface TransferFormProps {
  categories: Pick<Category, 'id' | 'name' | 'type'>[];
  accounts: Pick<Account, 'id' | 'name' | 'type' | 'currency_code' | 'color' | 'icon_name'>[];
}


export function TransferForm({ accounts, categories }: TransferFormProps) {
  const action = createTransfer;
  const { state, formAction, pending, closeOnSuccess } = useDialogFormState(
    action,
    initialState,
  );

  const [open, setOpen] = useState(false);
  const formRef = useFormErrorFocus(state?.fieldErrors, state);

  const [fromId, setFromId] = useState<string>(accounts[0]?.id ?? '');
  const [toId, setToId] = useState<string>(accounts[1]?.id ?? '');
  const [amount, setAmount] = useState<string>('');
  const [fee, setFee] = useState('0');
  const expenseCategories = categories.filter((category) => category.type === 'expense');
  const [feeCategoryId, setFeeCategoryId] = useState(expenseCategories[0]?.id ?? '');
  const [occurredAt, setOccurredAt] = useState<string>(todayIso());

  // To-dropdown: loại trừ account đang chọn làm from.
  const toOptions = useMemo(
    () => {
      const source = accounts.find((account) => account.id === fromId);
      return accounts.filter((account) => account.id !== fromId && account.currency_code === source?.currency_code && !(source?.type === 'cash' && account.type === 'cash'));
    },
    [accounts, fromId],
  );

  const effectiveToId = toOptions.some((account) => account.id === toId) ? toId : toOptions[0]?.id ?? '';
  if (effectiveToId !== toId) setToId(effectiveToId);

  // Mở dialog: reset form về giá trị mặc định. Event-driven, không dùng useEffect.
  const handleOpenChange = (next: boolean) => {
    if (next) {
      setFromId(accounts[0]?.id ?? '');
      setToId(accounts[1]?.id ?? '');
      setAmount(''); setFee('0'); setFeeCategoryId(expenseCategories[0]?.id ?? '');
      setOccurredAt(todayIso());
    }
    setOpen(next);
  };

  // Auto-close dialog khi submit thành công (useDialogFormState detect pending flip + null state).
  // Pattern giống account-form/transaction-form: setOpen(false) trong effect để match với lifecycle
  // của useActionState. KHÔNG dùng derived isOpen = open && !closeOnSuccess — setTimeout(0) reset
  // của hook sẽ ngay lập tức đảo closeOnSuccess về false, làm isOpen flip true → dialog bật lại.
  useEffect(() => {
    if (closeOnSuccess) {
      queueMicrotask(() => {
        setOpen(false);
        notify.success(m.transfer_create_toast());
      });
    }
  }, [closeOnSuccess]);

  // Shake khi có error (giống các form khác trong codebase).
  useEffect(() => {
    if (state?.error || (state?.fieldErrors && Object.keys(state.fieldErrors).length > 0)) {
      const el = formRef.current;
      if (!el) return;
      el.classList.remove('animate-brutal-shake');
      void el.offsetWidth;
      el.classList.add('animate-brutal-shake');
      const t = setTimeout(() => el.classList.remove('animate-brutal-shake'), 450);
      return () => clearTimeout(t);
    }
  }, [formRef, state]);

  const fieldError = (key: string): string | undefined =>
    state?.fieldErrors?.[key]?.[0];

  const triggerButton = (
    <Button variant="outline" className="gap-1.5">
      <ArrowLeftRight className="size-4" /> {m.transfer_create_btn()}
    </Button>
  );

  const noAccounts = toOptions.length === 0;
  const amountNum = Number(amount) || 0;
  const fromAcc = accounts.find((a) => a.id === fromId);
  const toAcc = accounts.find((a) => a.id === toId);

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger render={triggerButton as React.ReactElement} />
      <DialogContent className="overflow-y-auto sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{m.transfer_form_title()}</DialogTitle>
          <DialogDescription>{m.transfer_form_desc()}</DialogDescription>
        </DialogHeader>

        <form ref={formRef} action={formAction} onSubmit={(event) => submitPreservingValues(event, formAction)}>
          <div className="space-y-4">
            {state?.error ? (
              <Alert variant="destructive" tabIndex={-1}>
                <AlertDescription>{state.error}</AlertDescription>
              </Alert>
            ) : null}

            <div className="space-y-2">
              <Label htmlFor="from_account_id">{m.transfer_from_label()}</Label>
              <input type="hidden" name="from_account_id" value={fromId} />
              <Select
                value={fromId || FIRST_ACCOUNT}
                items={[
                  { value: FIRST_ACCOUNT, label: m.transfer_from_placeholder() },
                  ...accounts.map((a) => ({ value: a.id, label: a.name })),
                ]}
                onValueChange={(v) => v && v !== FIRST_ACCOUNT && setFromId(v)}
              >
                <SelectTrigger
                  id="from_account_id"
                  aria-invalid={Boolean(fieldError('from_account_id'))}
                  aria-describedby={fieldError('from_account_id') ? 'transfer-from_account_id-error' : undefined}
                  className="w-full">
                  <SelectValue placeholder={m.transfer_from_placeholder()} />
                </SelectTrigger>
                <SelectContent>
                  {accounts.map((acc) => {
                    const Icon = getIcon(acc.icon_name ?? '');
                    return (
                      <SelectItem key={acc.id} value={acc.id}>
                        <span className="inline-flex items-center gap-2">
                          <span
                            className="inline-flex size-4 shrink-0 items-center justify-center border border-border text-white"
                            style={{ backgroundColor: acc.color ?? 'var(--primary-foreground)' }}
                          >
                            <Icon className="size-3" />
                          </span>
                          <span>{acc.name}</span>
                        </span>
                      </SelectItem>
                    );
                  })}
                </SelectContent>
              </Select>
              {fieldError('from_account_id') ? (
                <p id="transfer-from_account_id-error" className="font-heading text-xs font-semibold text-destructive">
                  ⚠ {fieldError('from_account_id')}
                </p>
              ) : null}
            </div>

            <div className="space-y-2">
              <Label htmlFor="to_account_id">{m.transfer_to_label()}</Label>
              <input type="hidden" name="to_account_id" value={toId} />
              <Select
                value={toId || FIRST_ACCOUNT}
                items={[
                  { value: FIRST_ACCOUNT, label: m.transfer_to_placeholder() },
                  ...toOptions.map((a) => ({ value: a.id, label: a.name })),
                ]}
                onValueChange={(v) => v && v !== FIRST_ACCOUNT && setToId(v)}
              >
                <SelectTrigger
                  id="to_account_id"
                  aria-invalid={Boolean(fieldError('to_account_id'))}
                  aria-describedby={fieldError('to_account_id') ? 'transfer-to_account_id-error' : undefined}
                  className="w-full">
                  <SelectValue placeholder={m.transfer_to_placeholder()} />
                </SelectTrigger>
                <SelectContent>
                  {toOptions.length === 0 ? (
                    <SelectItem value="__empty__" disabled>
                      {m.transfer_to_placeholder()}
                    </SelectItem>
                  ) : (
                    toOptions.map((acc) => {
                      const Icon = getIcon(acc.icon_name ?? '');
                      return (
                        <SelectItem key={acc.id} value={acc.id}>
                          <span className="inline-flex items-center gap-2">
                            <span
                              className="inline-flex size-4 shrink-0 items-center justify-center border border-border text-white"
                              style={{ backgroundColor: acc.color ?? 'var(--primary-foreground)' }}
                            >
                              <Icon className="size-3" />
                            </span>
                            <span>{acc.name}</span>
                          </span>
                        </SelectItem>
                      );
                    })
                  )}
                </SelectContent>
              </Select>
              {fieldError('to_account_id') ? (
                <p id="transfer-to_account_id-error" className="font-heading text-xs font-semibold text-destructive">
                  ⚠ {fieldError('to_account_id')}
                </p>
              ) : null}
            </div>

            <div className="space-y-2">
              <Label htmlFor="amount">{m.transfer_amount_label()}</Label>
              <Input
                id="amount"
                aria-invalid={Boolean(fieldError('amount'))}
                aria-describedby={fieldError('amount') ? 'transfer-amount-error' : undefined}
                name="amount"
                type="number"
                step="any"
                min="0"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="0"
                required
              />
              {fieldError('amount') ? (
                <p id="transfer-amount-error" className="font-heading text-xs font-semibold text-destructive">
                  ⚠ {fieldError('amount')}
                </p>
              ) : null}
            </div>

            <div className="space-y-2">
              <Label htmlFor="occurred_at">{m.transactions_form_date_label()}</Label>
              <DatePicker
                id="occurred_at"
                aria-describedby={fieldError('occurred_at') ? 'transfer-occurred_at-error' : undefined}
                name="occurred_at"
                defaultValue={occurredAt}
                required
                aria-invalid={Boolean(fieldError('occurred_at'))}
              />
              {fieldError('occurred_at') ? (
                <p id="transfer-occurred_at-error" className="font-heading text-xs font-semibold text-destructive">
                  ⚠ {fieldError('occurred_at')}
                </p>
              ) : null}
            </div>

            <div className="space-y-2">
              <Label htmlFor="note">{m.transactions_form_note_label()}</Label>
              <Input
                id="note"
                aria-invalid={Boolean(fieldError('note'))}
                aria-describedby={fieldError('note') ? 'transfer-note-error' : undefined}
                name="note"
                placeholder={m.transfer_note_placeholder()}
                maxLength={200}
              />
              {fieldError('note') ? (
                <p id="transfer-note-error" className="font-heading text-xs font-semibold text-destructive">
                  ⚠ {fieldError('note')}
                </p>
              ) : null}
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="transfer_fee">{m.transactions_operation_fee()}</Label>
                <Input id="transfer_fee" aria-invalid={Boolean(fieldError('fee'))} aria-describedby={fieldError('fee') ? 'transfer-fee-error' : undefined} name="fee" type="number" min="0" step="0.01" value={fee} onChange={(event) => setFee(event.target.value)} />
                {fieldError('fee') && <p id="transfer-fee-error" className="text-sm text-destructive">{fieldError('fee')}</p>}
              </div>
              {Number(fee) > 0 && <div className="space-y-2">
                <Label htmlFor="fee_category_id">{m.transactions_form_category_label()}</Label>
                <input type="hidden" name="fee_category_id" value={feeCategoryId} />
                <Select value={feeCategoryId || FIRST_ACCOUNT} items={expenseCategories.map((category) => ({ value: category.id, label: category.name }))} onValueChange={(value) => value && setFeeCategoryId(value)}>
                  <SelectTrigger id="fee_category_id" aria-invalid={Boolean(fieldError('fee_category_id'))} aria-describedby={fieldError('fee_category_id') ? 'transfer-fee_category_id-error' : undefined} className="w-full"><SelectValue placeholder={m.transactions_form_category_label()} /></SelectTrigger>
                  <SelectContent>{expenseCategories.map((category) => <SelectItem key={category.id} value={category.id}>{category.name}</SelectItem>)}</SelectContent>
                </Select>
                {fieldError('fee_category_id') && <p id="transfer-fee_category_id-error" className="text-sm text-destructive">{fieldError('fee_category_id')}</p>}
              </div>}
            </div>

            {/* Preview (read-only) */}
            {fromAcc && toAcc && amountNum > 0 ? (
              <div className="rounded-xl border border-border bg-secondary/30 p-3">
                <div className="font-heading text-xs font-semibold text-muted-foreground">
                  {m.transfer_form_title()}
                </div>
                <div className="mt-1 flex min-w-0 flex-wrap items-baseline gap-2">
                  <span className="min-w-0 [overflow-wrap:anywhere] font-mono text-2xl font-bold">{formatCurrency(amountNum, fromAcc.currency_code)}</span>
                </div>
                <p className="mt-2 text-sm">{m.transactions_operation_fee()}: {formatCurrency(Number(fee) || 0, fromAcc.currency_code)}</p>
                <div className="mt-2 flex flex-wrap items-center gap-1.5 [overflow-wrap:anywhere] text-xs text-muted-foreground">
                  <span>{fromAcc.name}</span>
                  <ArrowLeftRight className="size-3" />
                  <span>{toAcc.name}</span>
                </div>
              </div>
            ) : null}
          </div>

          <DialogFooter className="mt-6">
            <Button
              type="button"
              variant="outline"
              onClick={() => setOpen(false)}
            >
              {m.common_cancel()}
            </Button>
            <Button
              type="submit"
              disabled={pending || noAccounts || amountNum <= 0}
            >
              {pending ? m.common_saving() : m.transfer_create_btn()}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
