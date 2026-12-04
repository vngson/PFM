import type { SupabaseClient } from '@supabase/supabase-js';
import { beforeEach, expect, it, vi } from 'vitest';
import { ensureUserProfile } from './ensure-profile';

const read = vi.fn();
const eq = vi.fn(() => ({ maybeSingle: read }));
const select = vi.fn(() => ({ eq }));
const insert = vi.fn();
const from = vi.fn(() => ({ select, insert }));
const client = { from } as unknown as SupabaseClient;
const owner = { id: 'verified-owner', email: 'a'.repeat(40) + '@example.com' };
beforeEach(() => {
  vi.clearAllMocks();
  read.mockResolvedValue({ data: null, error: null });
  insert.mockResolvedValue({ error: null });
});

it('creates only the verified owner with existing application defaults', async () => {
  expect(await ensureUserProfile(client, owner)).toBe(true);
  expect(eq).toHaveBeenCalledWith('id', owner.id);
  expect(insert).toHaveBeenCalledWith({ id: owner.id, username: 'a'.repeat(32), currency_code: 'VND', locale: 'vi-VN' });
});

it('preserves an existing profile including a soft-deleted profile', async () => {
  read.mockResolvedValue({ data: { id: owner.id, deleted_at: '2026-01-01' }, error: null });
  expect(await ensureUserProfile(client, owner)).toBe(false);
  expect(insert).not.toHaveBeenCalled();
});

it('does not turn a failed owner lookup into a missing profile', async () => {
  read.mockResolvedValue({ data: null, error: { message: 'lookup failed' } });
  await expect(ensureUserProfile(client, owner)).rejects.toThrow('lookup failed');
  expect(insert).not.toHaveBeenCalled();
});

it('retries a username collision without reading another owner, keeping the 32-character limit', async () => {
  insert.mockResolvedValueOnce({ error: { code: '23505', message: 'duplicate username' } });
  expect(await ensureUserProfile(client, owner)).toBe(true);
  expect(insert).toHaveBeenCalledTimes(2);
  expect(insert.mock.calls[1][0].username).toMatch(/^[a-z0-9_.]{32}$/);
  expect(eq.mock.calls.every(([column, id]) => column === 'id' && id === owner.id)).toBe(true);
});

it('accepts a concurrent owner creation without overwriting its settings', async () => {
  insert.mockResolvedValueOnce({ error: { code: '23505', message: 'duplicate id' } });
  read.mockResolvedValueOnce({ data: null, error: null }).mockResolvedValueOnce({ data: { id: owner.id }, error: null });
  expect(await ensureUserProfile(client, owner)).toBe(false);
  expect(insert).toHaveBeenCalledOnce();
});

it('fails after bounded retries when a profile remains hidden instead of reviving it', async () => {
  insert.mockResolvedValue({ error: { code: '23505', message: 'hidden existing id' } });
  await expect(ensureUserProfile(client, owner)).rejects.toThrow('hidden existing id');
  expect(insert).toHaveBeenCalledTimes(4);
  expect(insert.mock.calls.every(([row]) => !('deleted_at' in row) && !('scheduled_purge_at' in row))).toBe(true);
});

it('propagates an RLS write rejection instead of proceeding without a profile', async () => {
  insert.mockResolvedValueOnce({ error: { code: '42501', message: 'write denied' } });
  await expect(ensureUserProfile(client, owner)).rejects.toThrow('write denied');
  expect(insert).toHaveBeenCalledOnce();
});
