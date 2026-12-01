import { cache } from 'react';
import { getAccountRows, getCategoryRows } from '@/lib/supabase/queries';

// Reuse the same request-scoped rows as dashboard and other server components.
export const listActiveAccounts = cache(async () =>
  (await getAccountRows()).filter((account) => !account.is_archived),
);

export const listCategoriesForSelect = getCategoryRows;
