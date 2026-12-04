-- Repair environments missing the columns used by the existing deletion/restore flow.
-- Additive only: preserve existing rows, grants, RLS policies and triggers.
begin;

set local lock_timeout = '3s';
set local statement_timeout = '30s';

alter table public.profiles
  add column if not exists deleted_at timestamptz,
  add column if not exists scheduled_purge_at timestamptz;

create index if not exists profiles_deleted_at_idx
  on public.profiles (deleted_at, scheduled_purge_at)
  where deleted_at is not null;

-- Refresh PostgREST's schema after the transaction commits.
notify pgrst, 'reload schema';

commit;
