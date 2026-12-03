// Loading state cho budgets — list skeleton với progress bar.

import { SkeletonList } from '@/components/ui/skeleton-presets';

export default function BudgetsLoading() {
  return (
    <div className="space-y-6 px-4 py-6 md:px-6 md:py-8 lg:mx-auto lg:max-w-6xl">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="mt-3 h-10 w-64 max-w-full rounded-lg bg-muted" />
          <div className="mt-2 h-4 w-full max-w-96 rounded-md bg-muted" />
        </div>
      </div>
      <SkeletonList items={5} />
    </div>
  );
}
