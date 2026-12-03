import { afterEach, expect, it, vi } from 'vitest';
import { todayIso } from './date';

afterEach(() => vi.unstubAllEnvs());

it('uses the current local calendar date across the UTC midnight boundary', () => {
  vi.stubEnv('TZ', 'Asia/Ho_Chi_Minh');
  expect(todayIso(new Date('2026-12-02T17:30:00Z'))).toBe('2026-12-03');
  vi.stubEnv('TZ', 'America/Los_Angeles');
  expect(todayIso(new Date('2026-12-03T01:00:00Z'))).toBe('2026-12-02');
});

it('pads month/day and uses the clock when no date is passed', () => {
  vi.useFakeTimers();
  try {
    vi.setSystemTime(new Date(2026, 0, 2, 12));
    expect(todayIso()).toBe('2026-01-02');
  } finally {
    vi.useRealTimers();
  }
});
