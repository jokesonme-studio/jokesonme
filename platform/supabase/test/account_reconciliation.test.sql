-- 本機資料庫測試：0023 帳戶對帳欄位（預設值、支薪好友限兩人、標記未入帳不動稅務預留）
\set ON_ERROR_STOP on
-- 其他測試會數全庫的稽核筆數，所以這支跑完整個回滾
begin;
do $$
declare v_pool text; v_show uuid; v_tx uuid; v_before numeric; v_after numeric; v_n int;
begin
  perform set_config('app.actor', 'migration', true);
  insert into settlements (member, amount, date) values ('柏文', 100, '2026-12-01') returning pool into v_pool;
  if v_pool <> 'studio' then raise exception 'FAIL: pool 預設應為 studio，實際 %', v_pool; end if;
  insert into settlements (member, amount, date, pool) values ('傑哥', 100, '2026-12-01', 'duo');
  begin
    insert into settlements (member, amount, date, pool) values ('巧達', 100, '2026-12-01', 'duo');
    raise exception 'FAIL: 巧達的出款可以記成支薪好友';
  exception when check_violation then null; end;
  begin
    insert into settlements (member, amount, date, pool) values ('柏文', 100, '2026-12-01', 'other');
    raise exception 'FAIL: 不認識的 pool 被接受';
  exception when check_violation then null; end;

  insert into shows (name, type, performance_date) select '帳戶對帳測試', (enum_range(null::show_type))[1], '2026-12-01' returning id into v_show;
  insert into transactions (show_id, category, amount, date) values (v_show, '品牌贊助', 1000, '2026-12-01') returning id into v_tx;
  if (select cash_pending from transactions where id = v_tx) then raise exception 'FAIL: cash_pending 預設應為 false'; end if;
  select sum(amount) into v_before from transactions where show_id = v_show and auto_generated and deleted_at is null;
  update transactions set cash_pending = true where id = v_tx;
  select sum(amount), count(*) into v_after, v_n from transactions where show_id = v_show and auto_generated and deleted_at is null;
  if v_before <> -30 or v_after <> -30 or v_n <> 1 then raise exception 'FAIL: 標記未入帳改到稅務預留（% → %）', v_before, v_after; end if;
end $$;
rollback;
\echo 'ACCOUNT RECONCILIATION TESTS PASSED'
