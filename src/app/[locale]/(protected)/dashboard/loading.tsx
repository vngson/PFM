// Loading state cho dashboard — stat cards + chart grid.

import {
  SkeletonCard,
  SkeletonStat,
} from '@/components/ui/skeleton-presets';

export default function DashboardLoading() {
  return (
    <div className="perlora-dashboard space-y-6 px-4 py-6 md:px-6 md:py-8 lg:mx-auto lg:max-w-6xl">
      <div className="perlora-welcome space-y-3">
        <div className="h-3 w-64 max-w-full rounded-md bg-muted" />
        <div className="h-10 w-96 max-w-full rounded-lg bg-muted" />
        <div className="h-4 w-full max-w-96 rounded-md bg-muted" />
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <SkeletonStat />
        <SkeletonStat />
        <SkeletonStat />
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <SkeletonCard rows={5} />
        <SkeletonCard rows={5} />
        <SkeletonCard rows={5} />
        <SkeletonCard rows={5} />
      </div>
    </div>
  );
}
