'use client';

// NavLinks: dùng usePathname để highlight link hiện tại.
// Dynamic prefetch still runs proxy Auth/profile reads; load private routes on navigation.
// Active state dùng nền vàng nhạt để giữ điều hướng dễ nhận biết.
// Cùng một thanh điều hướng cho desktop và hàng thứ hai của mobile header.
// Labels lấy từ Paraglide messages.
// href buildLocalizedHref chèn /en prefix khi cần.
// `vi` là baseLocale nên href tự nhiên là "/dashboard" (không prefix), `en` thành "/en/dashboard".
// URL khớp giữa SSR (paraglideMiddleware đọc URL) và client → không hydration mismatch.
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { LayoutDashboard, Wallet, Receipt, Target } from 'lucide-react';
import { cn } from '@/lib/utils';
import { buildLocalizedHref, getLocale } from '@/lib/i18n/locale-path';
import * as m from '@/paraglide/messages';
import { NavLinkIcon } from './nav-link-icon';

interface NavLink {
  href: string;
  label: () => string;
  icon: typeof LayoutDashboard;
  soon?: boolean;
}

const links: NavLink[] = [
  { href: '/dashboard', label: () => m.nav_overview(), icon: LayoutDashboard },
  { href: '/transactions', label: () => m.nav_transactions(), icon: Receipt },
  { href: '/accounts', label: () => m.nav_accounts(), icon: Wallet },
  { href: '/budgets', label: () => m.nav_budgets(), icon: Target },
];

export function NavLinks() {
  const pathname = usePathname();

  return (
    <nav aria-label="Main" className="perlora-main-nav flex flex-nowrap items-center">
      {links.map((link) => {
        const Icon = link.icon;
        const localizedHref = buildLocalizedHref(link.href, getLocale());
        const active = pathname === localizedHref || pathname?.startsWith(localizedHref + '/');
        const isSoon = 'soon' in link && link.soon;
        return (
          <Link
            prefetch={false}
            key={link.href}
            href={isSoon ? '#' : localizedHref}
            aria-disabled={isSoon}
            aria-current={active ? 'page' : undefined}
            className={cn(
              'inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-border px-3 py-1.5 font-heading text-xs font-semibold transition-all active:shadow-none motion-safe:active:transition-none',
              active
                ? 'bg-secondary text-secondary-foreground shadow-brutal-sm'
                : 'bg-background text-foreground shadow-brutal-sm hover:bg-secondary/40',
              isSoon && 'pointer-events-none opacity-50',
            )}
          >
            <NavLinkIcon icon={Icon} className="size-4" />
            <span>{link.label()}</span>
            {isSoon ? (
              <span className="ml-0.5 text-[10px] opacity-70">
                {m.nav_soon_badge()}
              </span>
            ) : null}
          </Link>
        );
      })}
    </nav>
  );
}
