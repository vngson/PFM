-- Liên kết bút toán chuyển/rút tiền; tiền luân chuyển không phải thu nhập/chi tiêu.
-- Chạy trước khi triển khai code sử dụng operation_*.
begin;

alter table public.transactions
  add column if not exists operation_id uuid,
  add column if not exists operation_kind text,
  add column if not exists operation_role text;

alter table public.transactions drop constraint if exists transactions_operation_metadata;
alter table public.transactions add constraint transactions_operation_metadata check (
  (operation_id is null and operation_kind is null and operation_role is null)
  or (operation_id is not null and operation_kind is not null and operation_role is not null
      and operation_kind in ('transfer', 'withdrawal')
      and operation_role in ('movement', 'fee') and type in ('income', 'expense')
      and (operation_role <> 'fee' or type = 'expense'))
);
create index if not exists transactions_user_operation_idx
  on public.transactions (user_id, operation_id) where operation_id is not null;

-- Chỉ ghép cặp cũ được insert cùng một lần, cùng tiền tệ/số tiền/ghi chú,
-- đúng một dòng thu + một dòng chi và không có danh mục. Không suy đoán dòng lẻ.
with pairs as (
  select t.user_id, t.created_at, t.occurred_at, t.note,
         min(t.id::text)::uuid as operation_id
  from public.transactions t
  join public.accounts a on a.id = t.account_id and a.user_id = t.user_id
  where t.operation_id is null and t.category_id is null
    and (t.note = 'Chuyển tiền' or t.note like 'Chuyển tiền: %')
    and t.type in ('income', 'expense')
  group by t.user_id, t.created_at, t.occurred_at, t.note
  having count(*) = 2 and count(distinct t.account_id) = 2 and bool_or(a.type <> 'cash')
     and count(distinct a.currency_code) = 1
     and min(t.amount) = max(t.amount)
     and count(*) filter (where t.type = 'income') = 1
     and count(*) filter (where t.type = 'expense') = 1
)
update public.transactions t
set operation_id = p.operation_id, operation_kind = 'transfer', operation_role = 'movement'
from pairs p
where t.user_id = p.user_id and t.created_at = p.created_at
  and t.occurred_at = p.occurred_at and t.note = p.note
  and t.category_id is null and t.operation_id is null and t.type in ('income', 'expense');

-- Kiểm tra ở cuối transaction để bulk insert/delete luôn atomic, không cho mất một phía.
create or replace function public.assert_transaction_operation(p_user uuid, p_operation uuid)
returns void language plpgsql security invoker set search_path = public as $$
declare
  n integer; movements integer; fees integer; kinds integer; dates integer;
  currencies integer; kind text; net numeric; smallest numeric; largest numeric;
begin
  select count(*), count(*) filter (where operation_role = 'movement'),
         count(*) filter (where operation_role = 'fee'), count(distinct operation_kind),
         count(distinct occurred_at), min(operation_kind),
         coalesce(sum(case when type = 'income' then amount else -amount end)
           filter (where operation_role = 'movement'), 0),
         min(amount) filter (where operation_role = 'movement'),
         max(amount) filter (where operation_role = 'movement')
  into n, movements, fees, kinds, dates, kind, net, smallest, largest
  from public.transactions where user_id = p_user and operation_id = p_operation;
  if n = 0 then return; end if;
  select count(distinct a.currency_code) into currencies
  from public.transactions t join public.accounts a on a.id = t.account_id and a.user_id = t.user_id
  where t.user_id = p_user and t.operation_id = p_operation;
  if kinds <> 1 or dates <> 1 or currencies <> 1 or net <> 0 or smallest <> largest
     or (kind = 'transfer' and (movements <> 2 or fees > 1))
     or (kind = 'withdrawal' and (movements not in (2, 4) or fees > 1))
     or exists (
       select 1 from public.transactions t left join public.accounts a
         on a.id = t.account_id and a.user_id = t.user_id
       where t.user_id = p_user and t.operation_id = p_operation and a.id is null
     ) then
    raise exception 'Invalid transaction operation' using errcode = '23514';
  end if;
  if (select count(distinct account_id) from public.transactions
      where user_id = p_user and operation_id = p_operation and operation_role = 'movement')
      <> (case when movements = 4 then 3 else 2 end) then
    raise exception 'Invalid operation accounts' using errcode = '23514';
  end if;
  if kind = 'withdrawal' and (
    (select count(*) from public.transactions t join public.accounts a on a.id = t.account_id
      where t.user_id = p_user and t.operation_id = p_operation and t.operation_role = 'movement'
        and a.type = 'cash' and t.type = 'income') <> 1
    or exists (
      select 1 from public.transactions t join public.accounts a on a.id = t.account_id
      where t.user_id = p_user and t.operation_id = p_operation and t.operation_role = 'movement'
        and a.type = 'cash' and t.type <> 'income'
    )
  ) then
    raise exception 'Withdrawal needs one cash destination' using errcode = '23514';
  end if;
  if kind = 'withdrawal' and exists (
    select 1 from public.transactions t join public.accounts a on a.id = t.account_id
    where t.user_id = p_user and t.operation_id = p_operation and t.operation_role = 'movement'
    group by t.account_id, a.type
    having (count(*) = 2 and sum(case when t.type = 'income' then t.amount else -t.amount end) <> 0)
        or (count(*) = 1 and a.type <> 'cash' and bool_or(t.type = 'income'))
  ) then
    raise exception 'Invalid withdrawal flow' using errcode = '23514';
  end if;
end;
$$;

create or replace function public.validate_transaction_operation()
returns trigger language plpgsql security invoker set search_path = public as $$
begin
  if tg_op <> 'INSERT' and old.operation_id is not null then
    perform public.assert_transaction_operation(old.user_id, old.operation_id);
  end if;
  if tg_op <> 'DELETE' and new.operation_id is not null then
    perform public.assert_transaction_operation(new.user_id, new.operation_id);
  end if;
  return null;
end;
$$;
drop trigger if exists trg_transactions_operation on public.transactions;
create constraint trigger trg_transactions_operation
  after insert or update or delete on public.transactions
  deferrable initially deferred for each row execute function public.validate_transaction_operation();

-- Tổng hợp ở PostgreSQL, không bị giới hạn 1.000 dòng của REST API.
create or replace function public.get_month_comparison(p_month date)
returns table (period date, currency_code text, type public.transaction_type,
               category_id uuid, category_name text, amount numeric)
language sql stable security invoker set search_path = public as $$
  select date_trunc('month', t.occurred_at)::date, a.currency_code, t.type,
         t.category_id, c.name, sum(t.amount)
  from public.transactions t
  join public.accounts a on a.id = t.account_id and a.user_id = t.user_id
  left join public.categories c on c.id = t.category_id and c.user_id = t.user_id
  where t.user_id = auth.uid()
    and t.occurred_at >= date_trunc('month', p_month) - interval '1 month'
    and t.occurred_at < date_trunc('month', p_month) + interval '1 month'
    and t.type in ('income', 'expense')
    and (t.operation_role is null or t.operation_role = 'fee')
  group by 1, 2, 3, 4, 5;
$$;
revoke all on function public.get_month_comparison(date) from public;
grant execute on function public.get_month_comparison(date) to authenticated;

-- Dùng chung cho các số tổng/biểu đồ/ngân sách, không tải từng bút toán qua REST.
create or replace function public.get_month_totals(p_month date)
returns table (currency_code text, income numeric, expense numeric, posting_count bigint)
language sql stable security invoker set search_path = public as $$
  select a.currency_code,
         coalesce(sum(t.amount) filter (where t.type = 'income' and (t.operation_role is null or t.operation_role='fee')), 0),
         coalesce(sum(t.amount) filter (where t.type = 'expense' and (t.operation_role is null or t.operation_role='fee')), 0),
         count(distinct (t.operation_id is null, coalesce(t.operation_id,t.id)))
  from public.transactions t join public.accounts a on a.id=t.account_id and a.user_id=t.user_id
  where t.user_id=auth.uid()
    and t.occurred_at >= date_trunc('month',p_month)
    and t.occurred_at < date_trunc('month',p_month)+interval '1 month'
  group by a.currency_code;
$$;
create or replace function public.get_income_expense_trend(p_start date)
returns table (period date, currency_code text, type public.transaction_type, amount numeric)
language sql stable security invoker set search_path = public as $$
  select date_trunc('month',t.occurred_at)::date, a.currency_code, t.type, sum(t.amount)
  from public.transactions t join public.accounts a on a.id=t.account_id and a.user_id=t.user_id
  where t.user_id=auth.uid() and t.type in ('income','expense')
    and (t.operation_role is null or t.operation_role='fee')
    and t.occurred_at >= date_trunc('month',p_start)
    and t.occurred_at < date_trunc('month',current_date)+interval '1 month'
  group by 1,2,3;
$$;
create or replace function public.get_category_spending(p_month date)
returns table (category_id uuid, amount numeric, category jsonb)
language sql stable security invoker set search_path = public as $$
  select c.id, sum(t.amount), jsonb_build_object('id',c.id,'name',c.name,'icon_name',c.icon_name,'color',c.color)
  from public.transactions t
  join public.accounts a on a.id=t.account_id and a.user_id=t.user_id
  left join public.categories c on c.id=t.category_id and c.user_id=t.user_id
  where t.user_id=auth.uid() and t.type='expense'
    and (t.operation_role is null or t.operation_role='fee')
    and t.occurred_at >= date_trunc('month',p_month)
    and t.occurred_at < date_trunc('month',p_month)+interval '1 month'
  group by c.id,c.name,c.icon_name,c.color;
$$;
revoke all on function public.get_month_totals(date) from public;
revoke all on function public.get_income_expense_trend(date) from public;
revoke all on function public.get_category_spending(date) from public;
grant execute on function public.get_month_totals(date) to authenticated;
grant execute on function public.get_income_expense_trend(date) to authenticated;
grant execute on function public.get_category_spending(date) to authenticated;

notify pgrst, 'reload schema';
commit;
