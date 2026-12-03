'use client';

// QuickAddDialog: wrapper quanh TransactionForm (trigger="hidden" + controlled
// open/onOpenChange). Lắng nghe window event 'pfm:open-quick-add' để mở dialog
// từ MobileNav QuickAddFab và Command Palette Quick Add action.
//
// Mục đích: tái sử dụng TransactionForm thay vì maintain một QuickAddForm
// riêng — cùng validation, cùng form shake, cùng auto-close logic.
import { useCallback, useEffect, useRef, useState } from 'react';
import { TransactionForm } from './transaction-form';
import { getQuickAddOptions } from './quick-add-actions';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import * as m from '@/paraglide/messages';

export function QuickAddDialog() {
  const [open, setOpen] = useState(false);
  const [options, setOptions] = useState<Awaited<ReturnType<typeof getQuickAddOptions>> | null>(null);
  const [error, setError] = useState(false);
  const request = useRef({ id: 0 });

  const loadOptions = useCallback(async () => {
    const current = ++request.current.id;
    setOptions(null);
    setError(false);
    setOpen(true);
    try {
      const data = await getQuickAddOptions();
      if (current === request.current.id) setOptions(data);
    } catch {
      if (current === request.current.id) setError(true);
    }
  }, []);

  function changeOpen(next: boolean) {
    if (!next) request.current.id++;
    setOpen(next);
  }

  // Subscribe 'pfm:open-quick-add' window event (external system — use case
  // hợp lệ của useEffect). Cleanup remove listener khi unmount.
  useEffect(() => {
    const pendingRequest = request.current;
    const handler = () => { void loadOptions(); };
    window.addEventListener('pfm:open-quick-add', handler);
    return () => {
      pendingRequest.id++;
      window.removeEventListener('pfm:open-quick-add', handler);
    };
  }, [loadOptions]);

  if (!options) {
    return (
      <Dialog open={open} onOpenChange={changeOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{m.transactions_form_create_title()}</DialogTitle>
            <DialogDescription>{m.transactions_page_subtitle()}</DialogDescription>
          </DialogHeader>
          {error ? (
            <div role="alert" className="space-y-3">
              <p className="text-destructive">{m.quick_add_load_error()}</p>
              <Button type="button" variant="outline" onClick={() => { void loadOptions(); }}>{m.common_retry_action()}</Button>
            </div>
          ) : <p role="status" aria-live="polite">{m.common_loading()}</p>}
        </DialogContent>
      </Dialog>
    );
  }

  return (
    <TransactionForm
      // key reset state mỗi lần đóng → mở: form fields về defaults (type=expense,
      // account=first, category=first matching type). Match UX QuickAddForm cũ.
      key={open ? 'open' : 'closed'}
      accounts={options.accounts}
      categories={options.categories}
      trigger="hidden"
      open={open}
      onOpenChange={changeOpen}
    />
  );
}
