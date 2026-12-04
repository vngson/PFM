// EmptyState — placeholder thân thiện cho các list/grid rỗng.
// Hỗ trợ icon, title, description, và optional CTA action.

import Link from 'next/link';
import type { LucideIcon } from 'lucide-react';

interface EmptyStateProps {
  icon: LucideIcon;
  title: string;
  description?: string;
  /** Href cho CTA button — internal Link */
  actionHref?: string;
  actionLabel?: string;
  /** Hoặc custom action node (vd Button khác) */
  action?: React.ReactNode;
  className?: string;
}

export function EmptyState({
  icon: Icon,
  title,
  description,
  actionHref,
  actionLabel,
  action,
  className,
}: EmptyStateProps) {
  return (
    <div
      className={`flex flex-col items-center justify-center gap-3 rounded-xl border border-dashed border-border bg-card/50 px-6 py-12 text-center ${className ?? ''}`}
    >
      <div className="inline-flex size-12 items-center justify-center rounded-full bg-accent text-accent-foreground">
        <Icon className="size-6" />
      </div>
      <p className="font-heading text-base font-semibold">{title}</p>
      {description && (
        <p className="max-w-md text-sm text-muted-foreground">{description}</p>
      )}
      {(actionHref && actionLabel) || action ? (
        <div className="mt-2">
          {action ? (
            action
          ) : (
            <Link
              href={actionHref!}
              className="inline-flex h-10 items-center gap-2 rounded-md border border-transparent bg-primary px-4 font-heading text-xs font-semibold text-primary-foreground transition-colors duration-200 hover:bg-primary/85"
            >
              {actionLabel}
            </Link>
          )}
        </div>
      ) : null}
    </div>
  );
}
