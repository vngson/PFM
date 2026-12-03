// Locale-aware number/date formatters for the PFM app.
// Dùng getLocale() từ Paraglide runtime để chuyển format
// theo ngôn ngữ user chọn (vi → vi-VN, en → en-US).

import { getLocale } from '@/paraglide/runtime';

/** Map Paraglide locale → Intl BCP-47 locale. */
function toBcp47(locale: string): string {
  switch (locale) {
    case 'vi':
      return 'vi-VN';
    case 'en':
      return 'en-US';
    default:
      return 'vi-VN';
  }
}

/** Locale hiện tại dạng BCP-47 cho Intl.NumberFormat / Intl.DateTimeFormat. */
export function getNumberLocale(locale = getLocale()): string {
  return toBcp47(locale);
}

/** Format tiền tệ theo locale hiện tại. */
export function formatCurrency(amount: number, code: string, locale = getLocale()): string {
  return new Intl.NumberFormat(getNumberLocale(locale), {
    style: 'currency',
    currency: code,
  }).format(amount);
}

/** Format compact number cho chart Y-axis (1k, 1tr, 1t cho vi; 1K, 1M, 1B cho en). */
export function formatCurrencyCompact(amount: number, code: string): string {
  const locale = getLocale();
  const number = new Intl.NumberFormat(getNumberLocale(locale), { maximumSignificantDigits: 3 });
  if (locale === 'vi') {
    if (amount === 0) return '0';
    const abs = Math.abs(amount);
    if (abs >= 1_000_000_000) return `${number.format(amount / 1_000_000_000)}t${code}`;
    if (abs >= 1_000_000) return `${number.format(amount / 1_000_000)}tr${code}`;
    if (abs >= 1_000) return `${number.format(amount / 1_000)}k${code}`;
    return `${number.format(amount)}${code}`;
  }
  // English compact
  return new Intl.NumberFormat(getNumberLocale(), {
    notation: 'compact',
    maximumSignificantDigits: 3,
  }).format(amount);
}

/**
 * Format nhãn tháng ngắn cho picker/header: vi → "Tháng 9/2026", en → "Sep 2026".
 * `month` dạng YYYY-MM. Dùng được cả server (RSC) và client.
 */
export function formatMonthLabel(month: string, locale = getLocale()): string {
  const [yStr, mStr] = month.split('-');
  const y = Number(yStr);
  const mNum = Number(mStr);
  if (!y || !mNum) return month;
  if (locale === 'vi') {
    return `Tháng ${mNum}/${y}`;
  }
  return new Intl.DateTimeFormat('en-US', { month: 'short', year: 'numeric' }).format(
    new Date(y, mNum - 1, 1),
  );
}

/** Trả về tháng trước/sau (YYYY-MM), wrap năm khi qua tháng 1/12. */
export function shiftMonth(month: string, delta: number): string {
  const [yStr, mStr] = month.split('-');
  const y = Number(yStr);
  const mNum = Number(mStr);
  const d = new Date(y, mNum - 1 + delta, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}
