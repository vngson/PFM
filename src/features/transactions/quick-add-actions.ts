'use server';

import { listActiveAccounts, listCategoriesForSelect } from './queries';

// Both request-scoped loaders verify the current user with getUser() and scope queries by user_id.
export async function getQuickAddOptions() {
  const [accounts, categories] = await Promise.all([
    listActiveAccounts(),
    listCategoriesForSelect(),
  ]);
  return { accounts, categories };
}
