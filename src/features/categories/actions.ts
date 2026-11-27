'use server';

// Server Actions cho categories CRUD.

import { revalidatePath } from 'next/cache';
import * as m from '@/paraglide/messages';
import { createClient, getUser } from '@/lib/supabase/server';
import { categorySchema } from './schema';
import type { CategoryInput } from './schema';
import type { Category } from '@/types/database';

export type ActionState = {
  error?: string;
  fieldErrors?: Record<string, string[]>;
} | null;

async function requireUser() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await getUser();
  if (!user) {
    throw new Error(m.common_unauthorized());
  }
  return { supabase, user };
}

function categoryT() {
  return {
    category_name_required: m.zod_category_name_required,
    category_name_max: m.zod_category_name_max,
    category_type_required: m.zod_category_type_required,
    icon_required: m.zod_icon_required,
    icon_max: m.zod_icon_max,
    color_hex: m.zod_color_hex,
    sort_order_nonneg: m.zod_sort_order_nonneg,
  };
}

function formDataToObject(fd: FormData): Record<string, string> {
  const obj: Record<string, string> = {};
  for (const [k, v] of fd.entries()) {
    if (typeof v === 'string') obj[k] = v;
  }
  return obj;
}

export async function createCategory(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const parsed = categorySchema(categoryT()).safeParse(formDataToObject(formData));
  if (!parsed.success) {
    return { fieldErrors: parsed.error.flatten().fieldErrors };
  }

  const { supabase, user } = await requireUser();
  const data: CategoryInput = parsed.data;

  const { error } = await supabase.from('categories').insert({
    user_id: user.id,
    name: data.name,
    type: data.type,
    icon_name: data.icon_name,
    color: data.color,
    sort_order: data.sort_order ?? 0,
    is_default: false,
  });

  if (error) {
    if (error.code === '23505') {
      return { error: m.action_category_err_duplicate_create() };
    }
    if (error.code === '23514') {
      return { error: m.action_err_check_violation() };
    }
    console.error('[categories:create]', error.message);
    return { error: m.common_save_failed() };
  }

  revalidatePath('/categories');
  revalidatePath('/dashboard');
  return null;
}

export async function updateCategory(
  id: string,
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const parsed = categorySchema(categoryT()).safeParse(formDataToObject(formData));
  if (!parsed.success) {
    return { fieldErrors: parsed.error.flatten().fieldErrors };
  }

  const { supabase, user } = await requireUser();
  const data: CategoryInput = parsed.data;

  const { data: existing } = await supabase
    .from('categories')
    .select('user_id')
    .eq('id', id)
    .single();
  if (!existing || existing.user_id !== user.id) {
    return { error: m.action_category_err_not_found() };
  }

  const { error } = await supabase
    .from('categories')
    .update({
      name: data.name,
      type: data.type,
      icon_name: data.icon_name,
      color: data.color,
      sort_order: data.sort_order ?? 0,
    })
    .eq('id', id)
    .eq('user_id', user.id);

  if (error) {
    if (error.code === '23505') {
      return { error: m.action_category_err_duplicate_update() };
    }
    if (error.code === '23514') {
      return { error: m.action_err_check_violation() };
    }
    console.error('[categories:update]', error.message);
    return { error: m.common_save_failed() };
  }

  revalidatePath('/categories');
  revalidatePath('/dashboard');
  return null;
}

export async function deleteCategory(id: string): Promise<void> {
  const { supabase, user } = await requireUser();

  const { error } = await supabase
    .from('categories')
    .delete()
    .eq('id', id)
    .eq('user_id', user.id);

  if (error) {
    if (error.code === '23503') {
      throw new Error(m.action_category_err_delete_blocked());
    }
    throw new Error(error.message);
  }

  revalidatePath('/categories');
  revalidatePath('/dashboard');
}

export type CategoryWithUsage = Category & {
  usage: { txn: number; budget: number; recurring: number };
};

export async function listCategories(): Promise<CategoryWithUsage[]> {
  const { supabase, user } = await requireUser();
  const { data, error } = await supabase
    .from('categories')
    .select('*, transactions(count), budgets(count), recurring_transactions(count)')
    .eq('user_id', user.id)
    // Group theo type (Chi trước / Thu sau do enum order), trong mỗi group sort a-z theo name.
    // `sort_order` chỉ dùng làm fallback khi user tự sắp xếp — bỏ khỏi ORDER BY ở đây
    // để người dùng không bị "lệch" khi đặt sort_order tay.
    .order('type', { ascending: true })
    .order('name', { ascending: true });
  if (error) throw new Error(error.message);
  const rows = (data ?? []) as unknown as (Category & {
    transactions: { count: number }[];
    budgets: { count: number }[];
    recurring_transactions: { count: number }[];
  })[];
  return rows.map(({ transactions, budgets, recurring_transactions, ...category }) => ({
    ...category,
    usage: {
      txn: transactions[0]?.count ?? 0,
      budget: budgets[0]?.count ?? 0,
      recurring: recurring_transactions[0]?.count ?? 0,
    },
  }));
}
