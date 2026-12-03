import Link from 'next/link';
import Image from 'next/image';
import { buildLocalizedHref, getLocale } from '@/lib/i18n/locale-path';
import { cn } from '@/lib/utils';

interface BrandLogoProps {
  href?: string;
  className?: string;
  variant?: 'header' | 'auth';
}

// Perlora mark + wordmark — dùng chung ở header và auth pages.
// Default href qua buildLocalizedHref để theo locale hiện tại.
export function BrandLogo({ href, className, variant = 'header' }: BrandLogoProps) {
  // Re-eval mỗi render → đồng bộ với locale hiện tại (SSR + client URL strategy).
  const resolvedHref = href ?? buildLocalizedHref('/dashboard', getLocale());
  return (
    <Link
      prefetch={false}
      href={resolvedHref}
      className={cn(
        variant === 'auth' ? 'perlora-auth-lockup' : 'perlora-brand inline-flex shrink-0 items-center rounded-md whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring',
        className,
      )}
      aria-label="Perlora"
    >
      {variant === 'auth' ? (
        <Image src="/perlora-lockup.webp" alt="" width={440} height={440} priority />
      ) : (
        <>
          <Image src="/perlora-emblem.webp" alt="" width={192} height={185} className="perlora-header-emblem" priority />
          <Image src="/perlora-wordmark.webp" alt="" width={440} height={132} className="perlora-header-wordmark" priority />
        </>
      )}
    </Link>
  );
}
