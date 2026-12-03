import Link from 'next/link';
import Image from 'next/image';
import { buildLocalizedHref, getLocale } from '@/lib/i18n/locale-path';
import { cn } from '@/lib/utils';

interface BrandLogoProps {
  href?: string;
  className?: string;
}

// Perlora mark + wordmark — dùng chung ở header và auth pages.
// Default href qua buildLocalizedHref để theo locale hiện tại.
export function BrandLogo({ href, className }: BrandLogoProps) {
  // Re-eval mỗi render → đồng bộ với locale hiện tại (SSR + client URL strategy).
  const resolvedHref = href ?? buildLocalizedHref('/dashboard', getLocale());
  return (
    <Link
      href={resolvedHref}
      className={cn(
        'inline-flex shrink-0 items-center gap-2.5 rounded-md whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring',
        className,
      )}
      aria-label="Perlora"
    >
      <Image
        src="/perlora-logo.png"
        alt=""
        width={56}
        height={56}
        className="inline-block size-10 rounded-lg bg-[#fffdfa] p-0.5 ring-1 ring-border"
        priority
      />
      <span className="font-serif text-xl font-bold leading-none tracking-tight text-foreground sm:text-2xl">
        Perlora
      </span>
    </Link>
  );
}
