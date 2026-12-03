-- Repair confirmed accounts already using the app, without changing existing profiles,
-- financial data, consent records, Auth sessions, grants, policies or triggers.
begin;
set local lock_timeout = '3s';
set local statement_timeout = '30s';

do $$
declare
  account record;
  base text;
  candidate text;
  attempt integer;
begin
  for account in
    select u.id, u.email
    from auth.users u
    where u.email_confirmed_at is not null
      and not exists (select 1 from public.profiles p where p.id = u.id)
      and exists (select 1 from public.accounts a where a.user_id = u.id)
  loop
    base := left(regexp_replace(lower(split_part(coalesce(account.email, 'user'), '@', 1)), '[^a-z0-9_.]', '_', 'g'), 32);
    base := rpad(base, greatest(3, length(base)), 'x');
    for attempt in 0..3 loop
      candidate := case when attempt = 0 then base
        else left(base, 25) || '_' || left(replace(gen_random_uuid()::text, '-', ''), 6) end;
      begin
        insert into public.profiles (id, username, currency_code, locale)
        values (account.id, candidate, 'VND', 'vi-VN')
        on conflict (id) do nothing;
        exit;
      exception when unique_violation then
        if attempt = 3 then raise; end if;
      end;
    end loop;
  end loop;
end $$;

commit;
