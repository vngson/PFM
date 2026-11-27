'use client';

import { useLinkStatus } from 'next/link';
import { Loader2, type LucideIcon } from 'lucide-react';
import * as m from '@/paraglide/messages';

export function NavLinkIcon({ icon: Icon, className }: { icon: LucideIcon; className: string }) {
  const { pending } = useLinkStatus();

  if (!pending) return <Icon className={className} aria-hidden />;

  return (
    <span role="status" className="inline-flex">
      <Loader2 className={`${className} motion-safe:animate-spin`} aria-hidden />
      <span className="sr-only">{m.common_loading()}</span>
    </span>
  );
}
