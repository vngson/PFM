import { z } from 'zod';

const templateSchema = z.object({
  accountId: z.uuid(), categoryId: z.uuid().or(z.literal('')),
  type: z.enum(['income', 'expense']), amount: z.number().finite().positive(),
  note: z.string().max(200),
});
const preferencesSchema = z.object({ accountId: z.uuid().optional(), recent: z.array(templateSchema).max(5) });
export type EntryTemplate = z.infer<typeof templateSchema>;
export type EntryPreferences = z.infer<typeof preferencesSchema>;
type PreferenceStorage = Pick<Storage, 'getItem' | 'setItem'>;

export function readEntryPreferences(storage: PreferenceStorage | undefined, userId: string): EntryPreferences {
  if (!storage || !userId) return { recent: [] };
  try {
    const parsed = preferencesSchema.safeParse(JSON.parse(storage.getItem(`pfm:entry:${userId}`) ?? 'null'));
    return parsed.success ? parsed.data : { recent: [] };
  } catch { return { recent: [] }; }
}

export function saveEntryPreferences(storage: PreferenceStorage | undefined, userId: string, entry: EntryTemplate): EntryPreferences {
  const parsed = templateSchema.safeParse(entry);
  const previous = readEntryPreferences(storage, userId);
  if (!parsed.success || !userId) return previous;
  const identity = (item: EntryTemplate) => JSON.stringify(item);
  const recent = [parsed.data, ...previous.recent.filter((item) => identity(item) !== identity(parsed.data))].slice(0, 5);
  const next = { accountId: entry.accountId, recent };
  try { storage?.setItem(`pfm:entry:${userId}`, JSON.stringify(next)); } catch { /* Trình duyệt có thể chặn storage; giao dịch đã lưu vẫn thành công. */ }
  return next;
}

export function browserPreferenceStorage(): PreferenceStorage | undefined {
  try { return typeof window === 'undefined' ? undefined : window.localStorage; }
  catch { return undefined; }
}
