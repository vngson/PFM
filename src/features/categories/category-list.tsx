'use client';

// CategoryList: bảng category với 2 tabs (Chi tiêu / Thu nhập).
// Click tab → lọc table theo type tương ứng.
//
// Mỗi row có:
//   - icon box màu + tên (full, không truncate)
//   - usage badge (GD/NS/ĐK) hoặc "…" khi loading
//   - nút Sửa + Xoá trực tiếp trong row (xoá có confirm + usage warning)
//
// CategoryForm / AlertDialog render 1 lần ở root, controlled bởi editingCategory
// / deletingCategory, để lifecycle không bị ảnh hưởng bởi table re-render.
//
// Mobile (<md) layout:
// - Tab bar full-width 50/50 (giảm tab padding, badge count nhỏ gọn).
// - Card list 2-column: icon + name+meta | ⋮ menu. Tăng touch target 44pt+
//   cho menu button. Usage count nhỏ dưới tên (muted) thay vì dùng badge
//   "GD/NS/ĐK" dài dòng.
// Desktop (≥md): giữ table nguyên bản.

import { useMemo, useState, useTransition } from 'react';
import {
  MoreVertical,
  Trash2,
  Pencil,
  Tag,
  TrendingUp,
  TrendingDown,
  AlertTriangle,
} from 'lucide-react';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';

import { getIcon } from './icon-catalog';
import type { Category } from '@/types/database';
import { deleteCategory, type CategoryWithUsage } from './actions';
import { notify } from '@/lib/toast';
import { cn } from '@/lib/utils';
import * as m from '@/paraglide/messages';

interface CategoryListProps {
  categories: CategoryWithUsage[];
  /** Bấm Sửa → page handler set editingCategory thay vì list tự quản lý. */
  onEditCategory: (cat: Category) => void;
}

type Tab = 'expense' | 'income';

export function CategoryList({ categories, onEditCategory }: CategoryListProps) {
  const [pending, startTransition] = useTransition();
  const [deletingCategory, setDeletingCategory] = useState<Category | null>(null);
  const [activeTab, setActiveTab] = useState<Tab>('expense');
  const usageMap = useMemo(
    () => Object.fromEntries(categories.map((category) => [category.id, category.usage])),
    [categories],
  );

  const handleDelete = (id: string) => {
    startTransition(async () => {
      try {
        await deleteCategory(id);
        notify.success(m.categories_delete_toast());
        setDeletingCategory(null);
      } catch (e) {
        notify.error(e instanceof Error ? e.message : m.categories_err_delete());
        setDeletingCategory(null);
      }
    });
  };

  if (categories.length === 0) {
    return (
      <EmptyState
        icon={Tag}
        title={m.categories_empty_title()}
        description={m.categories_empty_short_desc()}
      />
    );
  }

  // Group by type cho tab counts.
  const expense = categories.filter((c) => c.type === 'expense');
  const income = categories.filter((c) => c.type === 'income');
  const visible = activeTab === 'expense' ? expense : income;
  const visibleCount = visible.length;

  const deletingUsage = deletingCategory ? usageMap[deletingCategory.id] : null;
  const deletingTotalUsage = deletingUsage
    ? deletingUsage.txn + deletingUsage.budget + deletingUsage.recurring
    : 0;

  const TABS: { key: Tab; label: string; icon: typeof TrendingDown; count: number }[] = [
    { key: 'expense', label: m.categories_group_expense(), icon: TrendingDown, count: expense.length },
    { key: 'income', label: m.categories_group_income(), icon: TrendingUp, count: income.length },
  ];

  return (
    <div className="space-y-3 md:space-y-4">
      {/* Tab bar — segmented neo-brutal style.
          Mobile: flex-1 mỗi tab để chia đều 50% viewport width, padding nhỏ
          (px-3 thay vì px-4) để chừa chỗ cho icon + label + count badge.
          Desktop: inline-flex với padding lớn hơn. */}
      <div
        role="tablist"
        aria-label={m.categories_group_expense() + ' / ' + m.categories_group_income()}
        className="flex w-full overflow-clip rounded-lg border border-border bg-card shadow-brutal-sm md:inline-flex md:w-auto"
      >
        {TABS.map((tab, idx) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.key;
          return (
            <button
              key={tab.key}
              id={`tab-${tab.key}`}
              type="button"
              role="tab"
              aria-selected={isActive}
              aria-controls="category-table"
              onClick={() => setActiveTab(tab.key)}
              className={cn(
                'inline-flex h-11 flex-1 items-center justify-center gap-1.5 px-3 font-heading text-xs font-semibold transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring md:h-10 md:flex-none md:gap-2 md:px-4',
                idx > 0 && 'border-l border-border',
                isActive
                  ? 'bg-secondary text-secondary-foreground'
                  : 'bg-card hover:bg-secondary/40',
              )}
            >
              <Icon className="size-4 shrink-0" />
              <span className="truncate">{tab.label}</span>
              {/* Count badge — size sm (h-5) trên mobile, default ≥md. */}
              <Badge
                variant={tab.key === 'income' ? 'income' : 'expense'}
                size="sm"
                className="min-w-5 justify-center px-1.5"
              >
                {tab.count}
              </Badge>
            </button>
          );
        })}
      </div>

      <div id="category-table" role="tabpanel" aria-labelledby={`tab-${activeTab}`}>
        {visibleCount === 0 ? (
          <div className="rounded-xl border border-dashed border-border bg-muted/40 px-4 py-6 text-center text-sm text-muted-foreground">
            {m.categories_no_categories_for_type({
              type:
                activeTab === 'expense'
                  ? m.categories_group_expense()
                  : m.categories_group_income(),
            })}
          </div>
        ) : (
          <>
            {/* Mobile + tablet card view (<lg) — table dùng từ ≥lg 1024px
                  để tránh columns whitespace-nowrap tràn ngang viewport 768-1023px. */}
            <div className="space-y-2 lg:hidden">
              {visible.map((cat) => {
                const CatIcon = getIcon(cat.icon_name);
                const usage = usageMap[cat.id];
                const totalUsage = usage
                  ? usage.txn + usage.budget + usage.recurring
                  : null;
                return (
                  <div
                    key={cat.id}
                    className="flex items-center gap-3 rounded-xl border border-border bg-card p-3 shadow-brutal-sm"
                  >
                    {/* Icon box — 48px cho touch-friendly scan + neo-brutal */}
                    <div
                      className="flex size-12 shrink-0 items-center justify-center rounded-lg border border-border text-white"
                      style={{ backgroundColor: cat.color }}
                      aria-hidden="true"
                    >
                      <CatIcon className="size-6" />
                    </div>
                    {/* Name + usage count */}
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-heading text-sm font-bold">
                        {cat.name}
                      </p>
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        {totalUsage === null
                          ? m.categories_usage_loading()
                          : totalUsage === 0
                            ? m.categories_usage_no_txn()
                            : `${totalUsage} ${m.categories_group_expense().toLowerCase()}`}
                      </p>
                    </div>
                    {/* Action menu — 44pt touch target */}
                    <DropdownMenu>
                      <DropdownMenuTrigger
                        render={
                          <Button
                            variant="ghost"
                            size="icon"
                            aria-label={m.categories_actions_aria({ name: cat.name })}
                          />
                        }
                      >
                        <MoreVertical className="size-5" />
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuItem onClick={() => onEditCategory(cat)}>
                          <Pencil className="size-4" /> {m.common_edit()}
                        </DropdownMenuItem>
                        <DropdownMenuItem
                          variant="destructive"
                          onClick={() => setDeletingCategory(cat)}
                        >
                          <Trash2 className="size-4" /> {m.common_delete()}
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </div>
                );
              })}
            </div>

            {/* Desktop table view (≥lg) */}
            <div className="hidden lg:block">
              <Table className="table-fixed">
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-[55%]">
                      {m.categories_table_name()}
                    </TableHead>
                    <TableHead className="w-[25%]">
                      {m.categories_table_usage()}
                    </TableHead>
                    <TableHead className="w-[20%] text-right"></TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {visible.map((cat) => {
                    const CatIcon = getIcon(cat.icon_name);
                    const usage = usageMap[cat.id];
                    return (
                      <TableRow key={cat.id}>
                        <TableCell className="!whitespace-normal align-top">
                          <div className="flex items-start gap-3">
                            <div
                              className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-border text-white"
                              style={{ backgroundColor: cat.color }}
                            >
                              <CatIcon className="size-4" />
                            </div>
                            <span className="font-heading font-bold leading-tight">
                              {cat.name}
                            </span>
                          </div>
                        </TableCell>
                        <TableCell>
                          {usage ? (
                            <UsageBadge usage={usage} />
                          ) : (
                            <span className="text-muted-foreground">
                              {m.categories_usage_loading()}
                            </span>
                          )}
                        </TableCell>
                        <TableCell>
                          <div className="flex items-center justify-end gap-1.5">
                            <Button
                              variant="ghost"
                              size="sm"
                              aria-label={m.categories_actions_aria({ name: cat.name })}
                              onClick={() => onEditCategory(cat)}
                            >
                              <Pencil className="size-3.5" /> {m.common_edit()}
                            </Button>
                            <Button
                              variant="ghost"
                              size="sm"
                              aria-label={m.categories_actions_aria({ name: cat.name })}
                              onClick={() => setDeletingCategory(cat)}
                              data-destructive="true"
                            >
                              <Trash2 className="size-3.5" /> {m.common_delete()}
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          </>
        )}
      </div>

      {/* Edit form do page-level wrapper (CategoryPageSections) own, mount 1 lần
          ở root. List không render <CategoryForm> nữa để tránh dual-mount
          race với page-level instance. */}

      {/* Delete confirm mount 1 lần ở root (không bên trong dropdown).
          Root-level mount tránh conflict lifecycle với Base UI Menu closing. */}
      <AlertDialog
        open={deletingCategory !== null}
        onOpenChange={(o) => {
          if (!o) setDeletingCategory(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {deletingCategory
                ? m.categories_delete_title({ name: deletingCategory.name })
                : m.categories_delete_title({ name: '' })}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {deletingTotalUsage > 0 ? (
                <span className="flex items-start gap-2 text-destructive">
                  <AlertTriangle className="mt-0.5 size-4 shrink-0" />
                  <span>
                    {m.categories_delete_blocked({ count: deletingTotalUsage })}
                  </span>
                </span>
              ) : (
                m.categories_delete_desc()
              )}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{m.common_cancel()}</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                if (deletingCategory) handleDelete(deletingCategory.id);
              }}
              disabled={pending || deletingTotalUsage > 0}
            >
              {pending ? m.common_deleting() : m.common_delete()}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function UsageBadge({
  usage,
}: {
  usage: { txn: number; budget: number; recurring: number };
}) {
  const total = usage.txn + usage.budget + usage.recurring;
  if (total === 0) {
    return (
      <span className="text-muted-foreground">
        {m.categories_usage_no_txn()}
      </span>
    );
  }
  const items: { count: number; label: string }[] = [];
  if (usage.txn > 0) items.push({ count: usage.txn, label: m.categories_usage_abbrev_txn() });
  if (usage.budget > 0) items.push({ count: usage.budget, label: m.categories_usage_abbrev_budget() });
  if (usage.recurring > 0) items.push({ count: usage.recurring, label: m.categories_usage_abbrev_recurring() });
  return (
    <span className="font-medium leading-snug">
      {items.map((it, i) => (
        <span key={it.label} className="block">
          {it.count} {it.label}
          {i < items.length - 1 ? '' : ''}
        </span>
      ))}
    </span>
  );
}
