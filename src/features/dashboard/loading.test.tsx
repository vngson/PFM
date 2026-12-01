import { expect, it, vi } from 'vitest';

const reads = vi.hoisted(() => {
  let releaseProfile!: (value: unknown) => void;
  let profileStarted!: () => void;
  const started = new Promise<void>((resolve) => { profileStarted = resolve; });
  const profile = new Promise((resolve) => { releaseProfile = resolve; });
  const query = { select: () => query, eq: () => query, single: () => { profileStarted(); return profile; } };
  return {
    started, releaseProfile,
    createClient: async () => ({ from: () => query }),
    getUser: async () => ({ data: { user: { id: 'demo', email: 'demo@example.com' } } }),
    accounts: vi.fn(async () => []), categories: vi.fn(async () => []),
    balances: vi.fn(async () => []), summary: vi.fn(async () => ({})),
    comparison: vi.fn(async () => []), trend: vi.fn(async () => []), breakdown: vi.fn(async () => []),
  };
});

vi.mock('@/lib/supabase/server', () => reads);
vi.mock('@/lib/i18n/server-locale', () => ({ getServerLocale: async () => 'en' }));
vi.mock('@/features/transactions/queries', () => ({ listActiveAccounts: reads.accounts, listCategoriesForSelect: reads.categories }));
vi.mock('@/features/transactions/actions', () => ({ getMonthSummary: reads.summary }));
vi.mock('@/features/dashboard/chart-actions', () => ({
  getAccountBalances: reads.balances, getMonthComparison: reads.comparison,
  getMonthlyTrend: reads.trend, getCategoryBreakdown: reads.breakdown,
}));
vi.mock('@/features/dashboard/dashboard-charts', () => ({ DashboardCharts: () => null }));
vi.mock('@/features/dashboard/month-insights', () => ({ MonthInsights: () => null }));
vi.mock('@/features/onboarding/wizard', () => ({ OnboardingWizard: () => null }));
vi.mock('@/features/transactions/month-picker', () => ({ MonthPicker: () => null }));

import DashboardPage from '@/app/[locale]/(protected)/dashboard/page';

it('starts stats, insights and charts before the profile/header query finishes', async () => {
  const page = DashboardPage({ searchParams: Promise.resolve({ month: '2026-12' }) });
  await reads.started;
  for (const read of [reads.balances, reads.summary, reads.comparison, reads.trend, reads.breakdown]) {
    expect(read).toHaveBeenCalledOnce();
  }
  expect(reads.summary).toHaveBeenCalledWith('2026-12');
  expect(reads.comparison).toHaveBeenCalledWith('2026-12');
  expect(reads.breakdown).toHaveBeenCalledWith('2026-12');
  reads.releaseProfile({ data: { full_name: 'Demo User', currency_code: 'VND' } });
  expect(await page).toBeTruthy();
});
