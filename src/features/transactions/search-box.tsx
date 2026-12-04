'use client';

// SearchBox: input tìm theo note giao dịch.
// Debounced 350ms rồi push ?q= vào URL — URL là source-of-truth nên shareable + back/forward hoạt động.
//
// Sync URL → local value: dùng state "lastUrlQ" ghi nhớ giá trị URL mà
// component đã từng thấy. Khi render mà URL q khác với lastUrlQ nhưng lại
// trùng với local value, tức là URL vừa được push từ chính component này
// → không cần reset. Khi URL q khác cả lastUrlQ lẫn local value, tức là URL
// đổi từ bên ngoài (back/forward, clear chip) → reset local value.
// State (không phải ref) để React rule "no refs during render" cho phép read.
import { useEffect, useRef, useState, useTransition } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Search, X } from 'lucide-react';

import { Input } from '@/components/ui/input';
import * as m from '@/paraglide/messages';

interface SearchBoxProps {
  defaultValue: string;
  placeholder?: string;
}

export function SearchBox({ defaultValue, placeholder }: SearchBoxProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const urlQ = searchParams.get('q') ?? '';
  const [value, setValue] = useState(defaultValue);
  // lastUrlQ state để tránh reset value khi URL vừa được push từ chính component.
  const [lastUrlQ, setLastUrlQ] = useState(urlQ);
  if (urlQ !== lastUrlQ) {
    // URL q thay đổi từ bên ngoài (back/forward, clear chip) → sync local value
    // về URL. Nếu URL q khác lastUrlQ nhưng trùng value, tức là URL vừa được
    // push từ chính component này (handleChange) → chỉ cần cập nhật lastUrlQ.
    setLastUrlQ(urlQ);
    if (urlQ !== value) {
      setValue(urlQ);
    }
  }
  const [, startTransition] = useTransition();
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => {
    if (timerRef.current) clearTimeout(timerRef.current);
  }, []);

  const pushQ = (next: string) => {
    const params = new URLSearchParams(window.location.search);
    if (next.trim()) params.set('q', next.trim());
    else params.delete('q');
    params.delete('before');
    params.delete('page');
    // Publish q immediately so another filter cannot restore a stale query while RSC loads.
    window.history.replaceState(null, '', `?${params.toString()}`);
    startTransition(() => {
      router.refresh();
    });
  };

  const handleChange = (v: string) => {
    setValue(v);
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => pushQ(v), 350);
  };

  const handleClear = () => {
    setValue('');
    if (timerRef.current) clearTimeout(timerRef.current);
    pushQ('');
  };

  return (
    <div className="relative max-w-sm lg:max-w-none">
      <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
      <Input
        aria-label={placeholder ?? m.common_search_placeholder_default()}
        type="text"
        value={value}
        onChange={(e) => handleChange(e.target.value)}
        placeholder={placeholder ?? m.common_search_placeholder_default()}
        className="pl-9 pr-9"
        maxLength={80}
      />
      {value ? (
        <button
          type="button"
          onClick={handleClear}
          aria-label={m.transactions_clear_search_aria()}
          className="absolute right-2 top-1/2 -translate-y-1/2 inline-flex size-5 items-center justify-center text-muted-foreground hover:text-foreground"
        >
          <X className="size-4" />
        </button>
      ) : null}
    </div>
  );
}
