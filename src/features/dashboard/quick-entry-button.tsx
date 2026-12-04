'use client';

import { Plus } from 'lucide-react';
import * as m from '@/paraglide/messages';

export function QuickEntryButton() {
  return (
    <button type="button" className="perlora-quick-entry" onClick={() => window.dispatchEvent(new CustomEvent('pfm:open-quick-add'))}>
      <Plus className="size-4" aria-hidden />
      {m.dashboard_quick_entry()}
    </button>
  );
}
