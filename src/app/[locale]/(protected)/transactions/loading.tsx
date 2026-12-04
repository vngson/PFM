// Loading state cho transactions — filter bar + table skeleton.

import { SkeletonTable } from '@/components/ui/skeleton-presets';

export default function TransactionsLoading() {
  return (
    <div className="space-y-6 px-4 py-6 md:px-6 md:py-8 lg:mx-auto lg:max-w-6xl">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="mt-3 h-10 w-64 max-w-full rounded-lg bg-muted" />
          <div className="mt-2 h-4 w-full max-w-96 rounded-md bg-muted" />
        </div>
      </div>
      <div className="h-12 w-full rounded-lg border border-border bg-muted" />
      <SkeletonTable rows={8} cols={5} />
    </div>
  );
}
