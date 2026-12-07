-- 本機資料庫測試：0021 稅務預留自動重算 trigger（直接寫 transactions 也會重算預留）
-- 最後更新：2026-12-07（Claude Code（Claude Opus 5.5）協助）
-- 修改摘要：新增。涵蓋直接 INSERT／批次 INSERT（同專案只重算一次）／UPDATE 金額、日期跨年、排除成員、分類、搬專案／
--   軟刪除與還原／硬刪除／不遞迴／共同基金支出／刪除專案／service_role 與受 RLS 限制的角色寫入／
--   finance_* 明確呼叫路徑結果與稽核不變／與獨立算式核對。
-- 重算次數用 pg_stat_xact_user_functions 計（本交易內 finance_sync_tax_reserve 被呼叫幾次），需要 track_functions。
\set ON_ERROR_STOP on
set track_functions = 'pl';

begin;
set local app.actor = 'migration';
insert into shows (id, name, type) values
  ('00000000-0000-0000-0000-0000000000e1', '觸發測試：直接寫入', 'special'),
  ('00000000-0000-0000-0000-0000000000e2', '觸發測試：批次甲', 'special'),
  ('00000000-0000-0000-0000-0000000000e3', '觸發測試：批次乙', 'special'),
  ('00000000-0000-0000-0000-0000000000e4', '觸發測試：批次丙', 'special'),
  ('00000000-0000-0000-0000-0000000000e5', '觸發測試：搬出', 'special'),
  ('00000000-0000-0000-0000-0000000000e6', '觸發測試：搬入', 'special'),
  ('00000000-0000-0000-0000-0000000000e7', '共同基金支出', 'other'),
  ('00000000-0000-0000-0000-0000000000e8', '觸發測試：角色', 'special'),
  ('00000000-0000-0000-0000-0000000000e9', '觸發測試：要刪的專案', 'special'),
  ('00000000-0000-0000-0000-0000000000ea', '觸發測試：明確呼叫', 'special');
commit;

-- trigger 與函式權限
do $$
begin
  if (select count(*) from pg_trigger where tgrelid = 'transactions'::regclass and tgname like 'transactions_sync_tax_reserve_%' and not tgisinternal) <> 3 then
    raise exception 'FAIL: 應有 INSERT／UPDATE／DELETE 三個 trigger';
  end if;
  if has_function_privilege('anon', 'transactions_sync_tax_reserve()', 'execute')
     or has_function_privilege('authenticated', 'transactions_sync_tax_reserve()', 'execute')
     or has_function_privilege('service_role', 'transactions_sync_tax_reserve()', 'execute') then
    raise exception 'FAIL: trigger 函式不該開放給應用角色直接執行';
  end if;
  if not (select prosecdef from pg_proc where proname = 'transactions_sync_tax_reserve') then
    raise exception 'FAIL: trigger 函式應為 security definer';
  end if;
  if not exists (select 1 from pg_proc where proname = 'transactions_sync_tax_reserve' and 'search_path=public, pg_temp' = any (proconfig)) then
    raise exception 'FAIL: security definer 函式要固定 search_path';
  end if;
end $$;

-- 1. 直接 INSERT 一筆收入 → 預留自動出現且為 3%，只重算一次；計次機制本身有效
do $$
declare
  e1 constant uuid := '00000000-0000-0000-0000-0000000000e1';
  n0 bigint; n1 bigint;
  r record;
begin
  perform set_config('app.actor', 'user:U_trigger', true);
  select coalesce(sum(calls), 0) into n0 from pg_stat_xact_user_functions where funcname = 'finance_sync_tax_reserve';
  insert into transactions (show_id, category, amount, date) values (e1, '演出票房', 12345, '2026-11-01');
  select coalesce(sum(calls), 0) into n1 from pg_stat_xact_user_functions where funcname = 'finance_sync_tax_reserve';
  if n1 - n0 <> 1 then raise exception 'FAIL: 一筆 INSERT 應重算 1 次，實際 %（track_functions 沒開的話這裡會是 0）', n1 - n0; end if;
  select count(*) as n, min(amount) as amount, min(date) as date into r from transactions where show_id = e1 and auto_generated and category = '稅務預留' and deleted_at is null;
  if r.n <> 1 or r.amount <> -370 or r.date <> date '2026-11-01' then
    raise exception 'FAIL: 直接 INSERT 後應自動有一筆 -370（12345×3%% 四捨五入），實際 % 筆 %（%）', r.n, r.amount, r.date;
  end if;
end $$;

-- 2. 批次 INSERT 多專案多筆：每個專案一份正確預留，同專案批次只重算一次；只改備註不重算
do $$
declare
  e2 constant uuid := '00000000-0000-0000-0000-0000000000e2';
  e3 constant uuid := '00000000-0000-0000-0000-0000000000e3';
  e4 constant uuid := '00000000-0000-0000-0000-0000000000e4';
  n0 bigint; n1 bigint; n int;
begin
  perform set_config('app.actor', 'user:U_trigger', true);
  select coalesce(sum(calls), 0) into n0 from pg_stat_xact_user_functions where funcname = 'finance_sync_tax_reserve';
  insert into transactions (show_id, category, amount, date, excluded_members)
  select e2, '演出票房', 1000, date '2026-10-01' + (i % 20), '{}' from generate_series(1, 100) i     -- 100 筆同專案
  union all
  select e3, '付費會員', 500, date '2026-10-01', array['芭樂'] from generate_series(1, 30) i        -- 30 筆
  union all
  select e4, '周邊商品', 700, ('2027-01-0' || (1 + i % 3))::date, '{}' from generate_series(1, 20) i;  -- 20 筆，2027
  select coalesce(sum(calls), 0) into n1 from pg_stat_xact_user_functions where funcname = 'finance_sync_tax_reserve';
  if n1 - n0 <> 3 then raise exception 'FAIL: 150 筆、3 個專案的批次 INSERT 應只重算 3 次，實際 %', n1 - n0; end if;

  if (select amount from transactions where show_id = e2 and auto_generated and deleted_at is null) <> -3000 then raise exception 'FAIL: 批次甲預留應為 -3000'; end if;
  if (select date from transactions where show_id = e2 and auto_generated and deleted_at is null) <> date '2026-10-20' then raise exception 'FAIL: 批次甲預留日期應為最新一筆 2026-10-20'; end if;
  if (select amount from transactions where show_id = e3 and auto_generated and deleted_at is null and excluded_members = array['芭樂']) <> -450 then raise exception 'FAIL: 批次乙預留應為 -450（排除芭樂）'; end if;
  if (select amount from transactions where show_id = e4 and auto_generated and deleted_at is null and extract(year from date) = 2027) <> -420 then raise exception 'FAIL: 批次丙 2027 預留應為 -420'; end if;
  select count(*) into n from transactions where show_id in (e2, e3, e4) and auto_generated and deleted_at is null;
  if n <> 3 then raise exception 'FAIL: 三個專案應各一筆預留，實際 %', n; end if;

  -- 只改不影響預留的欄位（備註）：不重算
  select coalesce(sum(calls), 0) into n0 from pg_stat_xact_user_functions where funcname = 'finance_sync_tax_reserve';
  update transactions set notes = '改備註' where show_id in (e2, e3, e4) and not auto_generated;
  select coalesce(sum(calls), 0) into n1 from pg_stat_xact_user_functions where funcname = 'finance_sync_tax_reserve';
  if n1 - n0 <> 0 then raise exception 'FAIL: 只改備註不該重算，實際 % 次', n1 - n0; end if;

  -- 批次 UPDATE 金額：同專案 100 筆只重算一次
  update transactions set amount = 2000 where show_id = e2 and not auto_generated;
  select coalesce(sum(calls), 0) into n0 from pg_stat_xact_user_functions where funcname = 'finance_sync_tax_reserve';
  if n0 - n1 <> 1 then raise exception 'FAIL: 100 筆同專案的批次 UPDATE 應只重算 1 次，實際 %', n0 - n1; end if;
  if (select amount from transactions where show_id = e2 and auto_generated and deleted_at is null) <> -6000 then raise exception 'FAIL: 批次改金額後預留應為 -6000'; end if;
end $$;

-- 3. UPDATE：金額、日期跨年、排除成員、分類
do $$
declare
  e1 constant uuid := '00000000-0000-0000-0000-0000000000e1';
  v_income uuid;
  v_merch uuid;
  v_other uuid;
  n int;
  v numeric;
begin
  perform set_config('app.actor', 'user:U_trigger', true);
  select id into v_income from transactions where show_id = e1 and category = '演出票房' and deleted_at is null;

  -- 改金額
  update transactions set amount = 20000 where id = v_income;
  if (select amount from transactions where show_id = e1 and auto_generated and deleted_at is null) <> -600 then raise exception 'FAIL: 改金額後預留應為 -600'; end if;

  -- 改日期跨年：2026 的預留消失，2027 出現一筆
  update transactions set date = '2027-01-02' where id = v_income;
  select count(*) into n from transactions where show_id = e1 and auto_generated and deleted_at is null;
  if n <> 1 then raise exception 'FAIL: 跨年後應只剩一筆預留，實際 %', n; end if;
  if not exists (select 1 from transactions where show_id = e1 and auto_generated and deleted_at is null and date = '2027-01-02' and amount = -600) then
    raise exception 'FAIL: 跨年後預留應為 2027-01-02 的 -600';
  end if;
  update transactions set date = '2026-11-01' where id = v_income;   -- 搬回來，後面用

  -- 改排除成員：預留換到新分組（且被正規化）
  update transactions set excluded_members = array['柏文', '傑哥'] where id = v_income;
  select count(*) into n from transactions where show_id = e1 and auto_generated and deleted_at is null;
  if n <> 1 then raise exception 'FAIL: 改排除成員後應只剩一筆預留，實際 %', n; end if;
  if (select excluded_members from transactions where show_id = e1 and auto_generated and deleted_at is null) <> array['傑哥', '柏文'] then
    raise exception 'FAIL: 預留沒有跟著換到新分組';
  end if;
  update transactions set excluded_members = '{}' where id = v_income;

  -- 改分類：周邊商品收入 5000 改成支出 → 預留縮小
  insert into transactions (show_id, category, amount, date) values (e1, '周邊商品', 5000, '2026-11-02') returning id into v_merch;
  if (select amount from transactions where show_id = e1 and auto_generated and deleted_at is null) <> -750 then raise exception 'FAIL: 加周邊收入後預留應為 -750'; end if;
  update transactions set category = '設備道具', amount = -5000 where id = v_merch;
  select amount into v from transactions where show_id = e1 and auto_generated and deleted_at is null;
  if v <> -600 then raise exception 'FAIL: 周邊收入改成支出後預留應縮回 -600，實際 %', v; end if;

  -- 只改分類：一筆 -2000 的其他支出改成退款 → 扣減基礎
  insert into transactions (show_id, category, amount, date) values (e1, '其他支出', -2000, '2026-11-03') returning id into v_other;
  if (select amount from transactions where show_id = e1 and auto_generated and deleted_at is null) <> -600 then raise exception 'FAIL: 一般支出不該影響預留'; end if;
  update transactions set category = '退款' where id = v_other;
  if (select amount from transactions where show_id = e1 and auto_generated and deleted_at is null) <> -540 then raise exception 'FAIL: 只改分類成退款後預留應為 -540'; end if;
  update transactions set category = '其他支出' where id = v_other;
  if (select amount from transactions where show_id = e1 and auto_generated and deleted_at is null) <> -600 then raise exception 'FAIL: 改回一般支出後預留應回到 -600'; end if;
end $$;

-- 4. show_id 搬移：舊專案預留消失、新專案出現（一個語句搬兩筆，兩個專案各重算一次）
do $$
declare
  e5 constant uuid := '00000000-0000-0000-0000-0000000000e5';
  e6 constant uuid := '00000000-0000-0000-0000-0000000000e6';
  n0 bigint; n1 bigint;
begin
  perform set_config('app.actor', 'user:U_trigger', true);
  insert into transactions (show_id, category, amount, date) values (e5, '演出票房', 10000, '2026-09-01'), (e5, '演出票房', 20000, '2026-09-02'), (e6, '演出票房', 1000, '2026-09-03');
  if (select amount from transactions where show_id = e5 and auto_generated and deleted_at is null) <> -900 then raise exception 'FAIL: 搬出前預留應為 -900'; end if;
  select coalesce(sum(calls), 0) into n0 from pg_stat_xact_user_functions where funcname = 'finance_sync_tax_reserve';
  update transactions set show_id = e6 where show_id = e5 and not auto_generated;
  select coalesce(sum(calls), 0) into n1 from pg_stat_xact_user_functions where funcname = 'finance_sync_tax_reserve';
  if n1 - n0 <> 2 then raise exception 'FAIL: 搬專案應重算舊、新專案各一次，實際 %', n1 - n0; end if;
  if exists (select 1 from transactions where show_id = e5 and auto_generated and deleted_at is null) then raise exception 'FAIL: 搬出後舊專案不該還有預留'; end if;
  if (select amount from transactions where show_id = e6 and auto_generated and deleted_at is null) <> -930 then raise exception 'FAIL: 搬入後新專案預留應為 -930'; end if;
end $$;

-- 5. 軟刪除與還原、硬刪除
do $$
declare
  e6 constant uuid := '00000000-0000-0000-0000-0000000000e6';
  v_id uuid;
begin
  perform set_config('app.actor', 'user:U_trigger', true);
  select id into v_id from transactions where show_id = e6 and amount = 20000;
  update transactions set deleted_at = now(), deleted_by = 'U_trigger' where id = v_id;
  if (select amount from transactions where show_id = e6 and auto_generated and deleted_at is null) <> -330 then raise exception 'FAIL: 軟刪除後預留應為 -330'; end if;
  update transactions set deleted_at = null, deleted_by = null where id = v_id;
  if (select amount from transactions where show_id = e6 and auto_generated and deleted_at is null) <> -930 then raise exception 'FAIL: 還原後預留應回到 -930'; end if;
  -- 硬刪除（只有資料庫擁有者能做；應用角色沒有 DELETE 權限，見 0007）
  delete from transactions where id = v_id;
  if (select amount from transactions where show_id = e6 and auto_generated and deleted_at is null) <> -330 then raise exception 'FAIL: 硬刪除後預留應為 -330'; end if;
  -- 硬刪除全部收入 → 預留軟刪除
  delete from transactions where show_id = e6 and not auto_generated;
  if exists (select 1 from transactions where show_id = e6 and auto_generated and deleted_at is null) then raise exception 'FAIL: 收入全部硬刪除後不該還有預留'; end if;
end $$;

-- 6. 不遞迴：直接寫預留列本身不觸發重算、不報錯；重算自己寫預留列也不會再觸發（1 筆收入只算 1 次，已在 1. 驗證）
do $$
declare
  e1 constant uuid := '00000000-0000-0000-0000-0000000000e1';
  v_res uuid;
  n0 bigint; n1 bigint;
begin
  perform set_config('app.actor', 'user:U_trigger', true);
  select id into v_res from transactions where show_id = e1 and auto_generated and deleted_at is null;
  select coalesce(sum(calls), 0) into n0 from pg_stat_xact_user_functions where funcname = 'finance_sync_tax_reserve';
  update transactions set notes = '手動改預留備註', amount = -1 where id = v_res;
  update transactions set amount = -600, notes = '系統自動：營所稅預留 3%' where id = v_res;
  select coalesce(sum(calls), 0) into n1 from pg_stat_xact_user_functions where funcname = 'finance_sync_tax_reserve';
  if n1 - n0 <> 0 then raise exception 'FAIL: 寫預留列本身不該重算，實際 % 次', n1 - n0; end if;
  if (select amount from transactions where id = v_res) <> -600 then raise exception 'FAIL: 預留列被意外改動'; end if;

  -- 把預留列「改成不是自動產生」：視為一般列，要重算（系統補一筆新的自動預留）
  insert into transactions (show_id, category, amount, date, auto_generated) values (e1, '稅務預留', -1, '2025-01-01', true);  -- 手動塞一筆假的自動預留：不重算
  select coalesce(sum(calls), 0) into n0 from pg_stat_xact_user_functions where funcname = 'finance_sync_tax_reserve';
  if n0 - n1 <> 0 then raise exception 'FAIL: 新增自動預留列不該重算'; end if;
  update transactions set auto_generated = false, category = '其他支出' where show_id = e1 and date = '2025-01-01';
  select coalesce(sum(calls), 0) into n1 from pg_stat_xact_user_functions where funcname = 'finance_sync_tax_reserve';
  if n1 - n0 <> 1 then raise exception 'FAIL: 預留列改成一般列應重算 1 次，實際 %', n1 - n0; end if;
end $$;

-- 7. 共同基金支出專案不產生預留
do $$
declare
  e7 constant uuid := '00000000-0000-0000-0000-0000000000e7';
begin
  perform set_config('app.actor', 'user:U_trigger', true);
  insert into transactions (show_id, category, amount, date) values (e7, '其他收入', 50000, '2026-11-05'), (e7, '行政雜支', -3000, '2026-11-05');
  if exists (select 1 from transactions where show_id = e7 and auto_generated) then raise exception 'FAIL: 共同基金支出不該有預留'; end if;
end $$;

-- 8. 刪除專案不報錯：同一個語句把收支連同專案一起硬刪（trigger 觸發時專案已不存在，要略過）
do $$
declare
  e9 constant uuid := '00000000-0000-0000-0000-0000000000e9';
begin
  perform set_config('app.actor', 'migration', true);
  insert into transactions (show_id, category, amount, date) values (e9, '演出票房', 10000, '2026-11-06');
  if not exists (select 1 from transactions where show_id = e9 and auto_generated and deleted_at is null) then raise exception 'FAIL: 要刪的專案應先有預留'; end if;
  with d as (delete from transactions where show_id = e9 returning 1)
  delete from shows where id = e9;
  if exists (select 1 from shows where id = e9) then raise exception 'FAIL: 專案沒刪掉'; end if;
  -- 外鍵（NO ACTION）仍然擋住還有收支的專案被單獨刪除：行為不變
  begin
    delete from shows where id = '00000000-0000-0000-0000-0000000000e1';
    raise exception 'FAIL: 還有收支的專案被刪掉了';
  exception when foreign_key_violation then null; end;
end $$;

-- 9a. service_role 直接寫入（平台後端的角色）：一樣重算
begin;
set local app.actor = 'user:U_service';
set local role service_role;
insert into transactions (show_id, category, amount, date) values ('00000000-0000-0000-0000-0000000000e8', '演出票房', 40000, '2026-11-10');
update transactions set amount = 30000 where show_id = '00000000-0000-0000-0000-0000000000e8' and category = '演出票房';
reset role;
do $$
begin
  if (select amount from transactions where show_id = '00000000-0000-0000-0000-0000000000e8' and auto_generated and deleted_at is null) <> -900 then
    raise exception 'FAIL: service_role 寫入後預留應為 -900';
  end if;
end $$;
commit;

-- 9b. 受 RLS 限制的角色（模擬日後若開放 authenticated 用 policy 寫入）：只看得到自己寫的列，
--     重算仍以函式擁有者身分看到整個專案，預留正確（若以呼叫者身分算，只會看到退款，預留會被誤刪）。整段 rollback，不留權限。
begin;
grant select, insert, update on transactions to authenticated;
-- 排除成員正規化（0013 的逐列 trigger，以呼叫者身分執行）需要這兩個函式
grant execute on function finance_normalize_excluded(text[]), finance_members() to authenticated;
create policy tax_trigger_test on transactions to authenticated using (recorded_by = 'rls-test') with check (recorded_by = 'rls-test');
set local app.actor = 'user:U_rls';
set local role authenticated;
do $$
begin
  if (select count(*) from transactions) <> 0 then raise exception 'FAIL: RLS 測試前提錯誤：authenticated 不該看到別人的列'; end if;
  begin
    perform finance_sync_tax_reserve('00000000-0000-0000-0000-0000000000e8');
    raise exception 'FAIL: authenticated 不該能直接呼叫 finance_sync_tax_reserve';
  exception when insufficient_privilege then null; end;
end $$;
insert into transactions (show_id, category, amount, date, recorded_by) values ('00000000-0000-0000-0000-0000000000e8', '退款', -10000, '2026-11-11', 'rls-test');
reset role;
do $$
begin
  if (select amount from transactions where show_id = '00000000-0000-0000-0000-0000000000e8' and auto_generated and deleted_at is null) is distinct from -600::numeric then
    raise exception 'FAIL: 受 RLS 限制的角色寫退款後，預留應為 (30000−10000)×3%% = -600';
  end if;
end $$;
rollback;
do $$
begin
  if has_table_privilege('authenticated', 'transactions', 'insert') then raise exception 'FAIL: 測試權限沒有回復'; end if;
  if (select amount from transactions where show_id = '00000000-0000-0000-0000-0000000000e8' and auto_generated and deleted_at is null) <> -900 then raise exception 'FAIL: rollback 後預留應回到 -900'; end if;
end $$;

-- 10. finance_* 明確呼叫路徑：結果與以前相同；trigger 先算過，明確呼叫不再寫入，稽核紀錄沒有多出雜訊
do $$
declare
  ea constant uuid := '00000000-0000-0000-0000-0000000000ea';
  v_id uuid;
  a0 bigint; a1 bigint;
  n0 bigint; n1 bigint;
begin
  perform set_config('app.actor', 'user:U_explicit', true);
  select count(*) into a0 from audit_log where table_name = 'transactions';
  select coalesce(sum(calls), 0) into n0 from pg_stat_xact_user_functions where funcname = 'finance_sync_tax_reserve';
  v_id := finance_save_transaction(null, ea, '{"category":"演出票房","notes":"票","amount":10000,"excluded_members":[],"date":"2026-11-20"}'::jsonb);
  select coalesce(sum(calls), 0) into n1 from pg_stat_xact_user_functions where funcname = 'finance_sync_tax_reserve';
  select count(*) into a1 from audit_log where table_name = 'transactions';
  if n1 - n0 <> 2 then raise exception 'FAIL: finance_save_transaction 應為 trigger 1 次＋明確呼叫 1 次，實際 %', n1 - n0; end if;
  if a1 - a0 <> 2 then raise exception 'FAIL: 稽核應恰好 2 筆（收入 INSERT、預留 INSERT），實際 %', a1 - a0; end if;
  if (select amount from transactions where show_id = ea and auto_generated and deleted_at is null) <> -300 then raise exception 'FAIL: 明確路徑預留應為 -300'; end if;

  perform finance_save_transaction(v_id, null, '{"category":"演出票房","notes":"票","amount":12000,"excluded_members":[],"date":"2026-11-20"}'::jsonb);
  select count(*) into a0 from audit_log where table_name = 'transactions';
  if a0 - a1 <> 2 then raise exception 'FAIL: 編輯後稽核應恰好 2 筆（收入 UPDATE、預留 UPDATE），實際 %', a0 - a1; end if;
  if (select amount from transactions where show_id = ea and auto_generated and deleted_at is null) <> -360 then raise exception 'FAIL: 明確路徑編輯後預留應為 -360'; end if;
  if not exists (select 1 from audit_log where table_name = 'transactions' and actor = 'user:U_explicit' and op = 'UPDATE'
                   and (new_values->>'auto_generated')::boolean and (new_values->>'amount')::numeric = -360) then
    raise exception 'FAIL: 預留的修改沒有以操作者身分記進稽核';
  end if;

  perform finance_import_transactions(('[{"show_id":"' || ea || '","category":"付費會員","notes":"匯","amount":1000,"date":"2026-11-21","excluded_members":[],"recorded_by":"應援匯入","oen_key":"oen:TRIG:income"}]')::jsonb);
  if (select amount from transactions where show_id = ea and auto_generated and deleted_at is null) <> -390 then raise exception 'FAIL: 匯入後預留應為 -390'; end if;
  perform finance_delete_transaction(v_id, 'U_explicit');
  if (select amount from transactions where show_id = ea and auto_generated and deleted_at is null) <> -30 then raise exception 'FAIL: 刪除後預留應為 -30'; end if;
  perform finance_set_show_participants(ea, array['芭樂'], true);
  if (select excluded_members from transactions where show_id = ea and auto_generated and deleted_at is null) <> array['芭樂'] then raise exception 'FAIL: 設定參與成員後預留應換分組'; end if;
  if (select count(*) from transactions where show_id = ea and auto_generated and deleted_at is null) <> 1 then raise exception 'FAIL: 明確路徑應只有一筆預留'; end if;
end $$;

-- 11. 與獨立算式核對（另寫一次規則，不呼叫 finance_sync_tax_reserve）：全庫每個專案、分組、年度的有效預留都對得上
do $$
declare
  bad int;
begin
  with base as (
    select t.show_id, t.excluded_members, to_char(t.date, 'YYYY') as y, t.amount, t.date
      from transactions t join shows s on s.id = t.show_id
     where t.deleted_at is null and s.name <> '共同基金支出'
       and not (t.auto_generated and t.category = '稅務預留')
       and (t.amount > 0 or t.category = any (array['退款', '演出票房', '付費會員', '商演合作', '周邊商品', '品牌贊助', '其他收入']))
  ), expected as (
    select show_id, excluded_members, y, -round(greatest(sum(amount), 0) * 3 / 100) as amount, max(date) as date
      from base group by 1, 2, 3 having round(greatest(sum(amount), 0) * 3 / 100) > 0
  ), actual as (
    select show_id, excluded_members, to_char(date, 'YYYY') as y, amount, date
      from transactions where deleted_at is null and auto_generated and category = '稅務預留'
  )
  select count(*) into bad from (
    (select * from expected except select * from actual) union all (select * from actual except select * from expected)
  ) x;
  if bad <> 0 then raise exception 'FAIL: 有 % 列預留與獨立算式不同', bad; end if;
end $$;
\echo 'TAX RESERVE TRIGGER TESTS PASSED'
