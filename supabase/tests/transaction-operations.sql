\set ON_ERROR_STOP on
-- Chỉ chạy trong database tạm đã nạp operations-fixtures.sql + migration 0010.
do $$ begin
  assert (select count(*) from transactions where operation_id is not null) = 2, 'Only the unambiguous old pair is linked';
  assert (select count(*) from transactions where operation_id is null and occurred_at='2026-07-02') = 4, 'Ambiguous history is preserved';
  assert (select current_balance from accounts where name='Bank A') = 930, 'Backfill preserves balances';
end $$;

begin;
set local role authenticated;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',true);
insert into transactions (user_id,account_id,type,amount,occurred_at,operation_id,operation_kind,operation_role) values
 ('10000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001','expense',200,'2026-08-15','40000000-0000-4000-8000-000000000001','transfer','movement'),
 ('10000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000002','income',200,'2026-08-15','40000000-0000-4000-8000-000000000001','transfer','movement');
-- Rút tiền cùng ngân hàng: 2 dòng luân chuyển + phí.
insert into transactions (user_id,account_id,category_id,type,amount,occurred_at,operation_id,operation_kind,operation_role) values
 ('10000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001',null,'expense',100,'2026-08-16','40000000-0000-4000-8000-000000000002','withdrawal','movement'),
 ('10000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000003',null,'income',100,'2026-08-16','40000000-0000-4000-8000-000000000002','withdrawal','movement'),
 ('10000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001','30000000-0000-4000-8000-000000000002','expense',5,'2026-08-16','40000000-0000-4000-8000-000000000002','withdrawal','fee');
-- Rút khác ngân hàng, miễn phí: không cần tạo dòng amount=0.
insert into transactions (user_id,account_id,type,amount,occurred_at,operation_id,operation_kind,operation_role) values
 ('10000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001','expense',50,'2026-08-17','40000000-0000-4000-8000-000000000003','withdrawal','movement'),
 ('10000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000002','income',50,'2026-08-17','40000000-0000-4000-8000-000000000003','withdrawal','movement'),
 ('10000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000002','expense',50,'2026-08-17','40000000-0000-4000-8000-000000000003','withdrawal','movement'),
 ('10000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000003','income',50,'2026-08-17','40000000-0000-4000-8000-000000000003','withdrawal','movement');
insert into transactions (user_id,account_id,category_id,type,amount,occurred_at) values
 ('10000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001',null,'income',1000,'2026-08-01'),
 ('10000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001','30000000-0000-4000-8000-000000000001','expense',100,'2026-08-02');
set constraints all immediate;
do $$ begin
  assert (select sum(amount) from get_month_comparison('2026-08-01') where period='2026-08-01' and type='income') = 1000, 'Movements are not income';
  assert (select sum(amount) from get_month_comparison('2026-08-01') where period='2026-08-01' and type='expense') = 105, 'Only the ATM fee is spending';
  assert (select expense from get_month_totals('2026-08-01') where currency_code='VND') = 105, 'Monthly totals match comparison';
  assert (select sum(amount) from get_category_spending('2026-08-01')) = 105, 'Categories include fees but not movements';
  assert (select current_balance from accounts where name='Cash') = 150, 'Both withdrawal flows credit cash correctly';
end $$;
commit;

-- Sửa/xóa một phía phải rollback, kể cả trigger số dư đã chạy.
do $$ begin
  begin
    update transactions set amount=201 where operation_id='40000000-0000-4000-8000-000000000001' and type='expense';
    set constraints all immediate;
    raise exception 'Expected rejection of one-sided edit';
  exception when check_violation then null; end;
  begin
    delete from transactions where operation_id='40000000-0000-4000-8000-000000000001' and type='income';
    set constraints all immediate;
    raise exception 'Expected rejection of one-sided deletion';
  exception when check_violation then null; end;
  assert (select count(*) from transactions where operation_id='40000000-0000-4000-8000-000000000001') = 2;
  begin
    update transactions set operation_kind=null where operation_id='40000000-0000-4000-8000-000000000001';
    raise exception 'Expected rejection of incomplete metadata';
  exception when check_violation then null; end;
end $$;

begin;
set local role authenticated;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000002',true);
do $$ begin
  assert (select count(*) from transactions) = 0, 'RLS hides other owners';
  assert (select count(*) from get_month_comparison('2026-08-01')) = 0, 'Comparison RPC also enforces ownership';
  assert (select count(*) from get_month_totals('2026-08-01')) = 0, 'Monthly totals respect RLS';
  assert (select count(*) from get_category_spending('2026-08-01')) = 0, 'Category totals respect RLS';
  delete from transactions where operation_id='40000000-0000-4000-8000-000000000001';
  assert not found, 'Cannot delete another owner operation';
end $$;
commit;

begin;
set local role authenticated;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',true);
delete from transactions where operation_id='40000000-0000-4000-8000-000000000002';
set constraints all immediate;
do $$ begin
  assert (select current_balance from accounts where name='Cash') = 50, 'Deleting a whole withdrawal reverses cash';
  assert (select sum(amount) from get_month_comparison('2026-08-01') where period='2026-08-01' and type='expense') = 100, 'Deleting the group also removes its fee';
end $$;
commit;

-- Không thể chuyển cùng một con số giữa hai đơn vị tiền tệ khác nhau.
do $$ begin
  begin
    insert into transactions (user_id,account_id,type,amount,occurred_at,operation_id,operation_kind,operation_role) values
      ('10000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001','expense',10,'2026-08-20','40000000-0000-4000-8000-000000000004','transfer','movement'),
      ('10000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000004','income',10,'2026-08-20','40000000-0000-4000-8000-000000000004','transfer','movement');
    set constraints all immediate;
    raise exception 'Expected rejection of different currencies';
  exception when check_violation then null; end;
  assert not exists (select 1 from transactions where operation_id='40000000-0000-4000-8000-000000000004'), 'The entire invalid operation rolls back';
end $$;

begin;
set local role authenticated;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',true);
insert into transactions (user_id,account_id,category_id,type,amount,occurred_at)
select '10000000-0000-4000-8000-000000000001'::uuid,'20000000-0000-4000-8000-000000000001'::uuid,
       '30000000-0000-4000-8000-000000000001'::uuid,'expense'::public.transaction_type,1,'2026-09-01'::date
from generate_series(1,1001);
do $$ begin
  assert (select expense from get_month_totals('2026-09-01') where currency_code='VND') = 1001, 'Monthly totals include more than 1,000 postings';
  assert (select sum(amount) from get_category_spending('2026-09-01')) = 1001, 'Category totals include more than 1,000 postings';
  assert (select sum(amount) from get_month_comparison('2026-09-01') where period='2026-09-01' and type='expense') = 1001, 'Aggregates include more than 1,000 postings';
end $$;
rollback;


begin;
set local role authenticated;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',true);
insert into transactions (user_id,account_id,category_id,type,amount,occurred_at,operation_id,operation_kind,operation_role) values
 ('10000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001',null,'expense',10,'2026-10-01','40000000-0000-4000-8000-000000000005','transfer','movement'),
 ('10000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000002',null,'income',10,'2026-10-01','40000000-0000-4000-8000-000000000005','transfer','movement'),
 ('10000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001','30000000-0000-4000-8000-000000000002','expense',3,'2026-10-01','40000000-0000-4000-8000-000000000005','transfer','fee');
set constraints all immediate;
do $$ begin
  assert (select income from get_month_totals('2026-10-01') where currency_code='VND') = 0, 'A paid transfer is not income';
  assert (select expense from get_month_totals('2026-10-01') where currency_code='VND') = 3, 'Only its fee is spending';
end $$;
commit;


begin;
set local role authenticated;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',true);
insert into transactions (user_id,account_id,type,amount,occurred_at) values
 ('10000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001','expense',7,'2026-11-01');
do $$ begin
  assert (select sum(amount) from get_category_spending('2026-11-01') where category_id is null) = 7, 'Uncategorized spending remains visible';
end $$;
rollback;


begin;
set local role authenticated;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',true);
insert into transactions (user_id,account_id,type,amount,occurred_at,operation_id,operation_kind,operation_role) values
 ('10000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001','expense',30,'2026-12-01','40000000-0000-4000-8000-000000000006','transfer','movement'),
 ('10000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000002','income',30,'2026-12-01','40000000-0000-4000-8000-000000000006','transfer','movement');
set constraints all immediate;
do $$ begin
  assert (select posting_count from get_month_totals('2026-12-01') where currency_code='VND') = 1, 'A free transfer counts once, not zero or twice';
  assert (select income+expense from get_month_totals('2026-12-01') where currency_code='VND') = 0, 'Its movement is not actual cash flow';
end $$;
rollback;

select 'Operation balances, atomicity, history, reporting and RLS: PASS' as result;
