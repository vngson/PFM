import { AsyncLocalStorage } from 'node:async_hooks';
import { describe, expect, it, vi } from 'vitest';

const { request } = vi.hoisted(() => ({ request: { headers: () => new Headers() } }));
vi.mock('next/headers', () => ({ headers: async () => request.headers() }));

import { getServerLocale } from './server-locale';
import { setLocale } from '@/paraglide/runtime';
import { formatCurrency, formatMonthLabel } from '@/lib/format';

describe('request locale', () => {
  it('keeps simultaneous English and Vietnamese requests independent of global locale', async () => {
    const storage = new AsyncLocalStorage<string>();
    request.headers = () => new Headers({ 'x-paraglide-locale': storage.getStore() ?? '' });
    setLocale('vi', { reload: false });
    const locales = await Promise.all(['en', 'vi', 'en', 'vi'].map((locale) =>
      storage.run(locale, async () => { await Promise.resolve(); return getServerLocale(); }),
    ));
    expect(locales).toEqual(['en', 'vi', 'en', 'vi']);
    expect(formatMonthLabel('2026-12', 'en')).toBe('Dec 2026');
    expect(formatMonthLabel('2026-12', 'vi')).toBe('Tháng 12/2026');
    expect(formatCurrency(1075000, 'VND', 'en')).toContain('1,075,000');
  });

  it('rejects missing and unsupported locale headers', async () => {
    for (const value of ['', 'fr']) {
      request.headers = () => new Headers({ 'x-paraglide-locale': value });
      expect(await getServerLocale()).toBe('vi');
    }
  });
});
