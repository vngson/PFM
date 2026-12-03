'use client';

// TransactionForm: dialog tạo/sửa giao dịch.
// - Loại (income/expense/transfer) → filter category tương ứng (transfer = no category)
// - Select account + category + amount + date + note
// Submit qua Server Action, hiển thị lỗi qua useActionState + form shake animation.
import { useEffect, useMemo, useRef, useState } from 'react';
import { Plus, Pencil } from 'lucide-react';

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
import { browserPreferenceStorage, readEntryPreferences, saveEntryPreferences, type EntryTemplate } from './entry-preferences';
import { useTransactionPreferenceUser } from './preference-scope';
import { formatCurrency } from '@/lib/format';
import { todayIso } from '@/lib/date';
import { notify } from '@/lib/toast';
import type { Account, Category, Transaction } from '@/types/database';
import {
  createTransaction,
  updateTransaction,
  type ActionState,
} from './actions';
import * as m from '@/paraglide/messages';

// Dropdown chỉ cho income/expense — transfer (chuyển khoản) dùng TransferForm
// riêng (tạo 2 row income+expense). Type 'transfer' trong enum giữ để
// backward-compat với data cũ và cho Transaction type — không cho user tạo
// mới qua form này.
const TYPE_ITEMS: { value: 'income' | 'expense'; label: string }[] = [
  { value: 'income', label: m.transactions_type_income() },
  { value: 'expense', label: m.transactions_type_expense() },
];

// Tài khoản đầu tiên trong list dùng làm fallback khi không có default.
const FIRST_ACCOUNT = '__first__';

const initialState: ActionState = null;

interface CategoryOption {
  id: string;
  name: string;
  type: Category['type'];
  icon_name: string;
  color: string;
}

interface TransactionFormProps {
  transaction?: Transaction;
  accounts: Pick<Account, 'id' | 'name' | 'currency_code' | 'color' | 'icon_name'>[];
  categories: CategoryOption[];
  trigger?: 'create' | 'edit' | 'hidden';
  /** Controlled open. Nếu không truyền thì form tự quản lý. */
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
}

export function TransactionForm({
  transaction,
  accounts,
  categories,
  trigger = 'create',
  open: openProp,
  onOpenChange,
}: TransactionFormProps) {
  const isEdit = !!transaction;
  const preferenceUser = useTransactionPreferenceUser();
  const [preferences, setPreferences] = useState(() => readEntryPreferences(browserPreferenceStorage(), preferenceUser));
  const submitted = useRef<EntryTemplate | null>(null);
  const action = isEdit
    ? updateTransaction.bind(null, transaction!.id)
    : createTransaction;
  const { state, formAction, pending, closeOnSuccess } = useDialogFormState(
    action,
    initialState,
  );

  const [openState, setOpenState] = useState(false);
  const isControlled = openProp !== undefined;
  const open = isControlled ? openProp : openState;
  const setOpen = (next: boolean) => {
    if (next && !isEdit) {
      const saved = readEntryPreferences(browserPreferenceStorage(), preferenceUser);
      setPreferences(saved);
      setAmount(''); setNote('');
      if (accounts.some((account) => account.id === saved.accountId)) setAccountId(saved.accountId!);
    }
    if (!isControlled) setOpenState(next);
    onOpenChange?.(next);
  };
  const formRef = useFormErrorFocus(state?.fieldErrors, state);
  const [type, setType] = useState<Transaction['type']>(transaction?.type ?? 'expense');
  const [accountId, setAccountId] = useState<string>(
    transaction?.account_id ?? (accounts.some((account) => account.id === preferences.accountId) ? preferences.accountId! : accounts[0]?.id ?? ''),
  );
  const [categoryId, setCategoryId] = useState<string>(transaction ? transaction.category_id ?? '' : categories.find((category) => category.type === 'expense')?.id ?? '');
  const [amount, setAmount] = useState(transaction?.amount?.toString() ?? '');
  const [note, setNote] = useState(transaction?.note ?? '');

  // Shake animation khi có error (giống auth form). Effect theo dõi pending
  // transition false→true→false + state có error → trigger đúng 1 lần sau
  // khi action submit về error. Effect này sync với external system (DOM),
  // không phải derived state — đây là use case hợp lệ của useEffect.
  useEffect(() => {
    if (
      pending ||
      !state?.error ||
      (state.fieldErrors && Object.keys(state.fieldErrors).length === 0)
    ) {
      return;
    }
    const el = formRef.current;
    if (!el) return;
    el.classList.remove('animate-brutal-shake');
    void el.offsetWidth; // restart animation
    el.classList.add('animate-brutal-shake');
    const t = setTimeout(() => el.classList.remove('animate-brutal-shake'), 450);
    return () => clearTimeout(t);
  }, [formRef, pending, state]);

  // Auto-close dialog + toast khi submit thành công
  useEffect(() => {
    if (closeOnSuccess) {
      queueMicrotask(() => {
        if (!isEdit && submitted.current) {
          setPreferences(saveEntryPreferences(browserPreferenceStorage(), preferenceUser, submitted.current));
        }
        setOpen(false);
        notify.success(isEdit ? m.transactions_update_toast() : m.transactions_create_toast());
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [closeOnSuccess, isEdit]);

  // Filter category theo type (transfer không cần — nhưng không cho user tạo
  // type='transfer' ở form này nữa, chỉ TransferForm riêng tạo 2 row income+expense).
  const filteredCategories = useMemo(
    () => categories.filter((c) => c.type === type),
    [type, categories],
  );

  // Khi đổi type, reset category nếu không còn hợp lệ. Compute derived state
  // (effectiveCategoryId) và apply via setState in render — React sẽ skip
  // re-render nếu giá trị không đổi (cùng pattern "derived state during
  // render" React docs khuyến nghị).
  const effectiveCategoryId = !categoryId || filteredCategories.some((c) => c.id === categoryId)
    ? categoryId
    : (filteredCategories[0]?.id ?? '');
  if (effectiveCategoryId !== categoryId) {
    setCategoryId(effectiveCategoryId);
  }

  // occurred_at: mặc định hôm nay (YYYY-MM-DD)
  const defaultDate = useMemo(() => {
    const v = transaction?.occurred_at ?? '';
    if (v) return v.slice(0, 10);
    return todayIso();
  }, [transaction]);

  const fieldError = (key: string): string | undefined =>
    state?.fieldErrors?.[key]?.[0];

  const triggerButton = isEdit ? (
    <Button variant="ghost" size="sm" className="gap-1.5">
      <Pencil className="size-3.5" /> {m.common_edit()}
    </Button>
  ) : (
    <Button className="gap-1.5">
      <Plus className="size-4" /> {m.transactions_create_btn_short()}
    </Button>
  );

  const categoryValue = categoryId || FIRST_ACCOUNT;

  const showTrigger = trigger !== 'hidden';
  const recent = preferences.recent.filter((entry) =>
    accounts.some((account) => account.id === entry.accountId)
    && (!entry.categoryId || categories.some((category) => category.id === entry.categoryId && category.type === entry.type)),
  );
  const presets = [
    { label: m.transactions_preset_coffee(), icon: 'Coffee' },
    { label: m.transactions_preset_lunch(), icon: 'Utensils' },
    { label: m.transactions_preset_fuel(), icon: 'Fuel' },
  ].flatMap((preset) => {
    const category = categories.find((item) => item.type === 'expense' && item.icon_name === preset.icon);
    return category ? [{ ...preset, categoryId: category.id }] : [];
  });
  function applyTemplate(entry: EntryTemplate) {
    setType(entry.type); setAccountId(entry.accountId); setCategoryId(entry.categoryId);
    setAmount(String(entry.amount)); setNote(entry.note);
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      {showTrigger ? (
        <DialogTrigger render={triggerButton as React.ReactElement} />
      ) : null}
      <DialogContent
        className="overflow-x-hidden overflow-y-auto max-sm:top-[calc(var(--form-viewport-top,0px)+1rem)] max-sm:left-4 max-sm:right-4 max-sm:w-auto max-sm:max-w-none max-sm:translate-x-0 max-sm:translate-y-0 sm:max-w-lg"
      >
        <DialogHeader>
          <DialogTitle>
            {isEdit ? m.transactions_form_edit_title() : m.transactions_form_create_title()}
          </DialogTitle>
          <DialogDescription>
            {m.transactions_page_subtitle()}
          </DialogDescription>
        </DialogHeader>

        <form ref={formRef} action={formAction} onSubmit={(event) => {
          submitPreservingValues(event, formAction);
          if (isEdit) return;
          const values = new FormData(event.currentTarget);
          submitted.current = {
            accountId: String(values.get('account_id') ?? ''), categoryId: String(values.get('category_id') ?? ''),
            type: values.get('type') === 'income' ? 'income' : 'expense',
            amount: Number(values.get('amount')), note: String(values.get('note') ?? ''),
          };
        }}>
          <div className="space-y-4">
            {!isEdit && (presets.length > 0 || recent.length > 0) && (
              <div className="space-y-3 border-b border-border pb-4">
                <p className="text-sm font-bold">{m.transactions_quick_templates()}</p>
                <div className="flex flex-wrap gap-2">
                  {presets.map((preset) => <Button key={preset.icon} type="button" variant="outline" size="sm" disabled={pending} onClick={() => {
                    setType('expense'); setCategoryId(preset.categoryId); setAmount(''); setNote(preset.label);
                  }}>{preset.label}</Button>)}
                </div>
                {recent.length > 0 && <div className="space-y-2">
                  <p className="text-xs text-muted-foreground">{m.transactions_recent_templates()}</p>
                  <div className="flex flex-wrap gap-2">
                    {recent.map((entry, index) => <Button key={index} type="button" variant="outline" size="sm" className="max-w-full" disabled={pending} onClick={() => applyTemplate(entry)}>
                      <span className="truncate">{entry.note || categories.find((category) => category.id === entry.categoryId)?.name || m.transactions_no_category()} · {formatCurrency(entry.amount, accounts.find((account) => account.id === entry.accountId)!.currency_code)}</span>
                    </Button>)}
                  </div>
                </div>}
              </div>
            )}
            {state?.error ? (
              <Alert variant="destructive" tabIndex={-1}>
                <AlertDescription>{state.error}</AlertDescription>
              </Alert>
            ) : null}

            <div className="space-y-2">
              <Label htmlFor="type">{m.transactions_form_type_label()}</Label>
              <Select
                // The parent dialog owns scroll locking; nested selects only position their list.
                modal={false}
                name="type"
                items={TYPE_ITEMS}
                value={type}
                onValueChange={(v) => setType(v as Transaction['type'])}
              >
                <SelectTrigger
                  id="type"
                  aria-invalid={Boolean(fieldError('type'))}
                  aria-describedby={fieldError('type') ? 'transactions-type-error' : undefined}
                className="w-full"
              >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent alignItemWithTrigger={false} align="start">
                  {TYPE_ITEMS.map((item) => (
                    <SelectItem key={item.value} value={item.value}>
                      {item.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {fieldError('type') ? (
                <p id="transactions-type-error" className="font-heading text-xs font-semibold text-destructive">
                  ⚠ {fieldError('type')}
                </p>
              ) : null}
            </div>

            <div className="space-y-2">
              <Label htmlFor="account_id">{m.transactions_form_account_label()}</Label>
              <input type="hidden" name="account_id" value={accountId} />
              <Select
                modal={false}
                value={accountId}
                items={accounts.map((a) => ({ value: a.id, label: a.name }))}
                onValueChange={(v) => v && setAccountId(v)}
              >
                <SelectTrigger
                  id="account_id"
                  aria-invalid={Boolean(fieldError('account_id'))}
                  aria-describedby={fieldError('account_id') ? 'transactions-account_id-error' : undefined}
                className="w-full"
              >
                  <SelectValue placeholder={m.transactions_form_account_label()} />
                </SelectTrigger>
                <SelectContent alignItemWithTrigger={false} align="start">
                  {accounts.length === 0 ? (
                    <SelectItem value="__empty__" disabled>
                      {m.transactions_form_no_accounts()}
                    </SelectItem>
                  ) : (
                    accounts.map((acc) => {
                      const Icon = getIcon(acc.icon_name ?? '');
                      return (
                        <SelectItem key={acc.id} value={acc.id}>
                          <span className="inline-flex items-center gap-2">
                            <span
                              className="inline-flex size-4 shrink-0 items-center justify-center border border-border"
                              style={{ backgroundColor: acc.color ?? 'var(--primary-foreground)' }}
                            >
                              <Icon className="size-3 text-white" />
                            </span>
                            <span>{acc.name}</span>
                          </span>
                        </SelectItem>
                      );
                    })
                  )}
                </SelectContent>
              </Select>
              {fieldError('account_id') ? (
                <p id="transactions-account_id-error" className="font-heading text-xs font-semibold text-destructive">
                  ⚠ {fieldError('account_id')}
                </p>
              ) : null}
            </div>

            {type !== 'transfer' ? (
              <div className="space-y-2">
                <Label htmlFor="category_id">{m.transactions_form_category_label()}</Label>
                <input
                  type="hidden"
                  name="category_id"
                  value={categoryId}
                />
                <Select modal={false} value={categoryValue} items={[{ value: FIRST_ACCOUNT, label: m.transactions_no_category() }, ...filteredCategories.map((c) => ({ value: c.id, label: c.name }))]} onValueChange={(v) => v && setCategoryId(v === FIRST_ACCOUNT ? '' : v)}>
                  <SelectTrigger
                    id="category_id"
                    aria-invalid={Boolean(fieldError('category_id'))}
                    aria-describedby={fieldError('category_id') ? 'transactions-category_id-error' : undefined}
                className="w-full"
              >
                    <SelectValue placeholder={m.transactions_form_category_label()} />
                  </SelectTrigger>
                  <SelectContent alignItemWithTrigger={false} align="start">
                    <SelectItem value={FIRST_ACCOUNT}>{m.transactions_no_category()}</SelectItem>
                    {filteredCategories.length === 0 ? (
                      <SelectItem value="__empty_cat__" disabled>
                        {m.categories_no_categories_for_type({
                          type: type === 'income' ? m.transactions_type_income() : m.transactions_type_expense(),
                        })}
                      </SelectItem>
                    ) : (
                      filteredCategories.map((cat) => {
                        const Icon = getIcon(cat.icon_name);
                        return (
                          <SelectItem key={cat.id} value={cat.id}>
                            <span className="inline-flex items-center gap-2">
                              <span
                                className="inline-flex size-4 shrink-0 items-center justify-center border border-border text-white"
                                style={{ backgroundColor: cat.color }}
                              >
                                <Icon className="size-3" />
                              </span>
                              <span>{cat.name}</span>
                            </span>
                          </SelectItem>
                        );
                      })
                    )}
                  </SelectContent>
                </Select>
                {fieldError('category_id') ? (
                  <p id="transactions-category_id-error" className="font-heading text-xs font-semibold text-destructive">
                    ⚠ {fieldError('category_id')}
                  </p>
                ) : null}
              </div>
            ) : null}

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-2">
                <Label htmlFor="amount">{m.transactions_form_amount_label()}</Label>
                <Input
                  id="amount"
                  aria-invalid={Boolean(fieldError('amount'))}
                  aria-describedby={fieldError('amount') ? 'transactions-amount-error' : undefined}
                  name="amount"
                  type="number"
                  inputMode="decimal"
                  step="any"
                  min="0"
                  value={amount}
                  onChange={(event) => setAmount(event.target.value)}
                  placeholder="0"
                  required
                />
                {fieldError('amount') ? (
                  <p id="transactions-amount-error" className="font-heading text-xs font-semibold text-destructive">
                    ⚠ {fieldError('amount')}
                  </p>
                ) : null}
              </div>
              <div className="space-y-2">
                <Label htmlFor="occurred_at">{m.transactions_form_date_label()}</Label>
                <DatePicker
                  id="occurred_at"
                  aria-describedby={fieldError('occurred_at') ? 'transactions-occurred_at-error' : undefined}
                  name="occurred_at"
                  defaultValue={defaultDate}
                  required
                  aria-invalid={Boolean(fieldError('occurred_at'))}
                />
                {fieldError('occurred_at') ? (
                  <p id="transactions-occurred_at-error" className="font-heading text-xs font-semibold text-destructive">
                    ⚠ {fieldError('occurred_at')}
                  </p>
                ) : null}
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="note">{m.transactions_form_note_label()}</Label>
              <Input
                id="note"
                aria-invalid={Boolean(fieldError('note'))}
                aria-describedby={fieldError('note') ? 'transactions-note-error' : undefined}
                name="note"
                value={note}
                onChange={(event) => setNote(event.target.value)}
                placeholder={m.transactions_form_note_placeholder()}
                maxLength={200}
              />
              {fieldError('note') ? (
                <p id="transactions-note-error" className="font-heading text-xs font-semibold text-destructive">
                  ⚠ {fieldError('note')}
                </p>
              ) : null}
            </div>
          </div>

          <DialogFooter className="mt-6">
            <Button
              type="button"
              variant="outline"
              onClick={() => setOpen(false)}
            >
              {m.common_cancel()}
            </Button>
            <Button type="submit" disabled={pending || accounts.length === 0}>
              {pending ? m.common_saving() : isEdit ? m.common_update() : m.common_create()}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
