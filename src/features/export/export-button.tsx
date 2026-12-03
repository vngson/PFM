'use client';

import { useState, useTransition } from 'react';
import { ChevronDown, Download, FileSpreadsheet, Loader2 } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { toast } from 'sonner';
import type { ExportResult } from './actions';
import type { ExportFormat } from './spreadsheet';
import * as m from '@/paraglide/messages';

interface ExportButtonProps {
  action: (format: ExportFormat) => Promise<ExportResult>;
  label?: string;
  variant?: 'default' | 'outline' | 'ghost';
  size?: 'default' | 'sm' | 'icon-sm';
}

export function ExportButton({
  action,
  label,
  variant = 'outline',
  size = 'default',
}: ExportButtonProps) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  // Default label resolve per-render (Paraglide needs runtime locale).
  const displayLabel = label ?? m.export_btn_label();

  const handleExport = (format: ExportFormat) => {
    setError(null);
    startTransition(async () => {
      try {
        const { filename, content } = await action(format);
        const blob = format === 'xlsx'
          ? new Blob([Uint8Array.from(atob(content), (char) => char.charCodeAt(0))], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })
          : new Blob([content], { type: 'text/csv;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      } catch (e) {
        const message = e instanceof Error ? e.message : m.export_error_toast();
        setError(message);
        toast.error(message);
      }
    });
  };

  return (
    <DropdownMenu>
      <DropdownMenuTrigger render={
        <Button type="button" variant={variant} size={size} disabled={pending}
          className="gap-1.5" aria-label={pending ? m.export_btn_pending() : displayLabel}
          aria-busy={pending} title={error ?? undefined} />
      }>
        {pending ? <Loader2 className="size-4 animate-spin" /> : <Download className="size-4" />}
        <span className="grid">
          <span className={`col-start-1 row-start-1 ${pending ? 'invisible' : ''}`} aria-hidden={pending}>
            {displayLabel}
          </span>
          <span className={`col-start-1 row-start-1 ${pending ? '' : 'invisible'}`} aria-hidden={!pending}>
            {m.export_btn_pending()}
          </span>
        </span>
        <ChevronDown className="size-3.5" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-44">
        <DropdownMenuItem onClick={() => handleExport('xlsx')}>
          <FileSpreadsheet /> {m.export_excel_label()}
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => handleExport('csv')}>
          <Download /> {m.export_csv_label()}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
