import { describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { Receipt } from 'lucide-react';

const status = vi.hoisted(() => ({ pending: false }));
vi.mock('next/link', () => ({ useLinkStatus: () => status }));

import { NavLinkIcon } from './nav-link-icon';

describe('navigation feedback', () => {
  it('shows the tab icon when idle and an accessible spinner while navigating', () => {
    status.pending = false;
    const idle = renderToStaticMarkup(<NavLinkIcon icon={Receipt} className="size-4" />);
    expect(idle).not.toContain('role="status"');

    status.pending = true;
    const pending = renderToStaticMarkup(<NavLinkIcon icon={Receipt} className="size-4" />);
    expect(pending).toContain('role="status"');
    expect(pending).toContain('motion-safe:animate-spin');
    expect(pending).toContain('sr-only');
  });
});
