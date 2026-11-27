import { describe, expect, it } from 'vitest';
import { readEntryPreferences, saveEntryPreferences, type EntryTemplate } from './entry-preferences';

function storage() {
  const values = new Map<string, string>();
  return { getItem: (key: string) => values.get(key) ?? null, setItem: (key: string, value: string) => { values.set(key, value); } };
}
const entry: EntryTemplate = { accountId: '20000000-0000-4000-8000-000000000001', categoryId: '30000000-0000-4000-8000-000000000001', type: 'expense', amount: 35000, note: 'Coffee' };

describe('quick entry preferences', () => {
  it('remembers the last successful account and isolates browser users', () => {
    const browser = storage();
    saveEntryPreferences(browser, 'one', entry);
    expect(readEntryPreferences(browser, 'one')).toEqual({ accountId: entry.accountId, recent: [entry] });
    expect(readEntryPreferences(browser, 'two')).toEqual({ recent: [] });
  });
  it('deduplicates recent entries and caps the list at five', () => {
    const browser = storage();
    for (let i = 0; i < 7; i++) saveEntryPreferences(browser, 'one', { ...entry, note: `Coffee ${i}` });
    saveEntryPreferences(browser, 'one', { ...entry, note: 'Coffee 6' });
    expect(readEntryPreferences(browser, 'one').recent).toHaveLength(5);
    expect(readEntryPreferences(browser, 'one').recent[0].note).toBe('Coffee 6');
  });
  it('handles blocked storage and invalid stored data without breaking a saved transaction', () => {
    const blocked = { getItem() { throw new Error('blocked'); }, setItem() { throw new Error('blocked'); } };
    expect(readEntryPreferences(blocked, 'one')).toEqual({ recent: [] });
    expect(saveEntryPreferences(blocked, 'one', entry).recent).toEqual([entry]);
    const browser = storage();
    browser.setItem('pfm:entry:one', '{invalid');
    expect(readEntryPreferences(browser, 'one')).toEqual({ recent: [] });
    expect(saveEntryPreferences(browser, 'one', { ...entry, amount: Infinity })).toEqual({ recent: [] });
    expect(saveEntryPreferences(browser, '', entry)).toEqual({ recent: [] });
  });
});
