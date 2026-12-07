-- 本機資料庫測試：0021 稅務預留自動重算 trigger（直接寫 transactions 也會重算預留）
-- 最後更新：2026-12-07（Claude Code（Claude Opus 5.5）協助）
-- 修改摘要：新增。涵蓋直接 INSERT／批次 INSERT（同專案只重算一次）／UPDATE 金額、日期跨年、排除成員、分類、搬專案／
--   軟刪除與還原／硬刪除／共同基金支出／刪除專案／service_role 與受 RLS 限制的角色寫入／與獨立算式核對。
--   第一次審查後（REVIEW1）調整與新增：
--   - 6. 直接改／搬／軟刪／硬刪／新增自動預留列、一般列與自動預留列互轉都會重算並自我修復；不遞迴、不重複 INSERT；
--     撞唯一索引的直接寫入照常失敗；維運直接呼叫 finance_sync_tax_reserve 不會多觸發一次重算。
--   - 10. finance_* 函式延後：每支只重算 1 次（以前 trigger＋明確呼叫 = 2 次），稽核筆數與 0021 之前相同。
--   - 12. finance_oen_approve 同專案多筆（income／fee／refund）：同一份資料分別在「關掉 trigger（PR 前）」與「開著 trigger」
--     下核准，比對預留稽核序列、重算次數、最終預留完全相同；重算次數 = 受影響專案數。
--   - 13. finance_import_transactions 部分略過：重算只在最後各一次、依 show_id 排序。
--   - 14. 0 列語句、INSERT … ON CONFLICT DO UPDATE、從別的 trigger 寫 transactions（拿掉 pg_trigger_depth 保護後會重算）、
--     finance_* 丟例外後同一交易的直接寫入仍會重算。
--   第二次審查後（pr25-rereview S-3）新增：
--   - 15a. 0021 的簽章樣式在中日文緊接簽章、帶 schema 前綴時比得到，前接英數底線時比不到（不需語系）。
--   - 15b. 切到已安裝的非英文 lc_messages 後，直接 INSERT 與 finance_save_transaction 各只重算 1 次（沒安裝就略過）。
-- 重算次數用 pg_stat_xact_user_functions 計（本交易內 finance_sync_tax_reserve 被呼叫幾次），需要 track_functions（superuser）。
-- 反向驗證：scripts/test-db-reverse.sh（拿掉 trigger、拿掉延後清單時這支測試必須失敗）。
\set ON_ERROR_STOP on
set track_functions = 'pl';

-- 本交易內 finance_sync_tax_reserve 被呼叫的累計次數
create function pg_temp.sync_calls() returns bigint language sql as $$
  select coalesce(sum(calls), 0) from pg_stat_xact_user_functions where funcname = 'finance_sync_tax_reserve'
$$;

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
  ('00000000-0000-0000-0000-0000000000ea', '觸發測試：明確呼叫', 'special'),
  ('00000000-0000-0000-0000-0000000000eb', '觸發測試：別的 trigger 寫入', 'special'),
  ('00000000-0000-0000-0000-0000000000ec', '觸發測試：ON CONFLICT', 'special'),
  ('00000000-0000-0000-0000-0000000000f1', '觸發測試：核准甲', 'special'),
  ('00000000-0000-0000-0000-0000000000f2', '觸發測試：核准乙', 'special'),
  ('00000000-0000-0000-0000-0000000000f3', '觸發測試：匯入甲', 'special'),
  ('00000000-0000-0000-0000-0000000000f4', '觸發測試：匯入乙', 'special');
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
  -- 延後清單比對的是函式簽章：簽章若被改掉（加參數、改名），這裡會先失敗，提醒回來改 0021 的 c_deferred
  perform 'finance_oen_approve(jsonb,text)'::regprocedure, 'finance_import_transactions(jsonb)'::regprocedure,
          'finance_save_transaction(uuid,uuid,jsonb)'::regprocedure, 'finance_delete_transaction(uuid,text)'::regprocedure,
          'finance_set_show_participants(uuid,text[],boolean)'::regprocedure, 'finance_sync_tax_reserve(uuid)'::regprocedure;
  -- 會寫 transactions 的 plpgsql 函式只能是已知的這幾支（新增的話要決定是否加進延後清單）
  if exists (
    select 1 from pg_proc p join pg_namespace ns on ns.oid = p.pronamespace
     where ns.nspname = 'public' and p.prolang = (select oid from pg_language where lanname = 'plpgsql')
       and p.prosrc ~* '(insert\s+into|update|delete\s+from)\s+(public\.)?transactions\M'
       and p.proname not in ('finance_oen_approve', 'finance_import_transactions', 'finance_save_transaction',
                             'finance_delete_transaction', 'finance_set_show_participants', 'finance_sync_tax_reserve')
  ) then
    raise exception 'FAIL: 有新的函式會寫 transactions，請決定是否加進 0021 的延後清單（c_deferred）';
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

-- 6. 直接寫自動預留列本身（S1）：會重算並自我修復；不遞迴、不重複 INSERT；撞唯一索引的直接寫入照常失敗
--    此時 e1 的有效列：演出票房 20000（2026-11-01，全員）、設備道具 -5000、其他支出 -2000 → 預留 2026 全員 -600
do $$
declare
  e1 constant uuid := '00000000-0000-0000-0000-0000000000e1';
  e5 constant uuid := '00000000-0000-0000-0000-0000000000e5';
  v_res uuid;
  v_other uuid;
  v_conv uuid;
  n0 bigint;
  a0 bigint;
  n int;
  r record;
begin
  perform set_config('app.actor', 'user:U_trigger', true);

  -- 共用檢查：e1 只剩一筆有效預留，且是 2026 全員 -600
  create function pg_temp.assert_e1_ok(label text) returns void language plpgsql as $f$
  declare r record;
  begin
    select count(*) as n, min(amount) as amount, min(date) as date, min(excluded_members::text) as ex into r
      from transactions where show_id = '00000000-0000-0000-0000-0000000000e1' and auto_generated and category = '稅務預留' and deleted_at is null;
    if r.n <> 1 or r.amount <> -600 or r.date <> date '2026-11-01' or r.ex <> '{}' then
      raise exception 'FAIL: %：e1 應恰好一筆 2026-11-01 全員 -600 的預留，實際 % 筆 %（%，%）', label, r.n, r.amount, r.date, r.ex;
    end if;
  end $f$;
  perform pg_temp.assert_e1_ok('前提');

  -- 6a. 直接改預留金額 → 重算 1 次並改回；稽核恰好 2 筆 UPDATE（手動、修復），沒有新增列
  select id into v_res from transactions where show_id = e1 and auto_generated and category = '稅務預留' and deleted_at is null;
  select count(*) into n from transactions where show_id = e1 and auto_generated;
  select max(id) into a0 from audit_log;
  n0 := pg_temp.sync_calls();
  update transactions set notes = '手動改預留', amount = -1 where id = v_res;
  if pg_temp.sync_calls() - n0 <> 1 then raise exception 'FAIL: 直接改預留金額應重算 1 次，實際 %', pg_temp.sync_calls() - n0; end if;
  if (select amount from transactions where id = v_res) <> -600 then raise exception 'FAIL: 直接改預留金額後應自動改回 -600'; end if;
  if (select count(*) from transactions where show_id = e1 and auto_generated) <> n then raise exception 'FAIL: 改預留金額不該多出任何列'; end if;
  if (select count(*) from audit_log where id > a0 and table_name = 'transactions' and op = 'UPDATE' and row_id = v_res::text) <> 2
     or (select count(*) from audit_log where id > a0 and table_name = 'transactions') <> 2 then
    raise exception 'FAIL: 直接改預留金額應恰好 2 筆稽核（手動 UPDATE、修復 UPDATE）';
  end if;
  update transactions set notes = '系統自動：營所稅預留 3%' where id = v_res;  -- 只改備註：不重算
  perform pg_temp.assert_e1_ok('6a');

  -- 6b. 改預留日期到沒有收入的年度 → 那筆被軟刪除、2026 補一筆新的
  n0 := pg_temp.sync_calls();
  update transactions set date = '2025-06-01' where id = v_res;
  if pg_temp.sync_calls() - n0 <> 1 then raise exception 'FAIL: 改預留日期應重算 1 次'; end if;
  if (select deleted_at from transactions where id = v_res) is null then raise exception 'FAIL: 搬到 2025 的預留應被軟刪除'; end if;
  perform pg_temp.assert_e1_ok('6b 改日期');

  -- 6c. 改預留的排除成員 → 那筆被軟刪除、全員分組補回
  select id into v_res from transactions where show_id = e1 and auto_generated and category = '稅務預留' and deleted_at is null;
  update transactions set excluded_members = array['芭樂'] where id = v_res;
  if (select deleted_at from transactions where id = v_res) is null then raise exception 'FAIL: 改了排除成員的預留應被軟刪除'; end if;
  perform pg_temp.assert_e1_ok('6c 改排除成員');

  -- 6d. 直接軟刪除預留 → 補回一筆
  select id into v_res from transactions where show_id = e1 and auto_generated and category = '稅務預留' and deleted_at is null;
  n0 := pg_temp.sync_calls();
  update transactions set deleted_at = now(), deleted_by = 'U_trigger' where id = v_res;
  if pg_temp.sync_calls() - n0 <> 1 then raise exception 'FAIL: 軟刪除預留應重算 1 次'; end if;
  perform pg_temp.assert_e1_ok('6d 軟刪除');

  -- 6e. 直接硬刪除預留 → 補回一筆
  select id into v_res from transactions where show_id = e1 and auto_generated and category = '稅務預留' and deleted_at is null;
  delete from transactions where id = v_res;
  perform pg_temp.assert_e1_ok('6e 硬刪除');

  -- 6f. 把預留搬到別的專案（e5 已沒有收入）→ 兩個專案各重算 1 次：e1 補回、e5 多出來的那筆被軟刪除
  select id into v_res from transactions where show_id = e1 and auto_generated and category = '稅務預留' and deleted_at is null;
  n0 := pg_temp.sync_calls();
  update transactions set show_id = e5 where id = v_res;
  if pg_temp.sync_calls() - n0 <> 2 then raise exception 'FAIL: 搬預留應重算新舊專案各 1 次，實際 %', pg_temp.sync_calls() - n0; end if;
  if exists (select 1 from transactions where show_id = e5 and auto_generated and deleted_at is null) then raise exception 'FAIL: 搬到 e5 的預留應被軟刪除'; end if;
  perform pg_temp.assert_e1_ok('6f 搬專案');

  -- 6g. 直接 INSERT 一筆假的自動預留（2025，沒撞索引）→ 重算 1 次，假列被軟刪除
  n0 := pg_temp.sync_calls();
  insert into transactions (show_id, category, amount, date, auto_generated) values (e1, '稅務預留', -1, '2025-01-01', true) returning id into v_res;
  if pg_temp.sync_calls() - n0 <> 1 then raise exception 'FAIL: 新增假的自動預留應重算 1 次'; end if;
  if (select deleted_at from transactions where id = v_res) is null then raise exception 'FAIL: 假的自動預留應被軟刪除'; end if;
  perform pg_temp.assert_e1_ok('6g 假預留');

  -- 6h. 在已有預留的分組年度再塞一筆自動預留：唯一索引擋下，語句失敗、什麼都沒變
  begin
    insert into transactions (show_id, category, amount, date, auto_generated) values (e1, '稅務預留', -1, '2026-05-01', true);
    raise exception 'FAIL: 重複的自動預留應被唯一索引擋下';
  exception when unique_violation then null; end;
  perform pg_temp.assert_e1_ok('6h 撞索引');

  -- 6i. 一般列改成自動預留列：同分組同年度已有預留 → 唯一索引擋下；沒有預留的年度 → 重算後被軟刪除
  select id into v_other from transactions where show_id = e1 and category = '其他支出' and deleted_at is null;
  begin
    update transactions set auto_generated = true, category = '稅務預留' where id = v_other;
    raise exception 'FAIL: 一般列改成重複的自動預留應被唯一索引擋下';
  exception when unique_violation then null; end;
  insert into transactions (show_id, category, amount, date) values (e1, '其他支出', -100, '2025-03-01') returning id into v_conv;
  n0 := pg_temp.sync_calls();
  update transactions set auto_generated = true, category = '稅務預留' where id = v_conv;
  if pg_temp.sync_calls() - n0 <> 1 then raise exception 'FAIL: 一般列改成自動預留應重算 1 次'; end if;
  if (select deleted_at from transactions where id = v_conv) is null then raise exception 'FAIL: 改成自動預留的 2025 列（不該有預留）應被軟刪除'; end if;
  perform pg_temp.assert_e1_ok('6i 一般列改自動預留');

  -- 6j. 反向：自動預留列改成一般列 → 重算 1 次，系統補一筆新的自動預留；改出來的那筆一般支出不影響預留
  select id into v_res from transactions where show_id = e1 and auto_generated and category = '稅務預留' and deleted_at is null;
  n0 := pg_temp.sync_calls();
  update transactions set auto_generated = false, category = '其他支出' where id = v_res;
  if pg_temp.sync_calls() - n0 <> 1 then raise exception 'FAIL: 預留列改成一般列應重算 1 次，實際 %', pg_temp.sync_calls() - n0; end if;
  perform pg_temp.assert_e1_ok('6j 自動預留改一般列');
  update transactions set deleted_at = now(), deleted_by = 'U_trigger' where id = v_res;  -- 收掉那筆一般支出，後面不受影響
  perform pg_temp.assert_e1_ok('6j 收尾');

  -- 6k. 維運直接呼叫 finance_sync_tax_reserve（交易外層、深度 0）：只算它自己那 1 次，它寫預留列不會再觸發 trigger 重算
  alter table transactions disable trigger transactions_sync_tax_reserve_upd;
  update transactions set amount = -5 where show_id = e1 and auto_generated and category = '稅務預留' and deleted_at is null;  -- 造一筆過期的預留
  alter table transactions enable trigger transactions_sync_tax_reserve_upd;
  n0 := pg_temp.sync_calls();
  perform finance_sync_tax_reserve(e1);
  if pg_temp.sync_calls() - n0 <> 1 then raise exception 'FAIL: 直接呼叫 finance_sync_tax_reserve 應只算 1 次（不該再被 trigger 觸發），實際 %', pg_temp.sync_calls() - n0; end if;
  perform pg_temp.assert_e1_ok('6k 直接呼叫');

  -- 整段下來沒有重複的有效自動預留
  if exists (select 1 from transactions where auto_generated and category = '稅務預留' and deleted_at is null
              group by show_id, excluded_members, extract(year from date) having count(*) > 1) then
    raise exception 'FAIL: 出現重複的自動預留';
  end if;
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

-- 10. finance_* 明確呼叫路徑（M1：延後）：trigger 在這些函式裡不做事，每支只有函式最後那 1 次重算；
--     結果與稽核筆數和 0021 之前相同；函式結束後（含丟例外後）同一交易的直接寫入照常由 trigger 重算
do $$
declare
  ea constant uuid := '00000000-0000-0000-0000-0000000000ea';
  v_id uuid;
  v_res uuid;
  a0 bigint; a1 bigint;
  n0 bigint;
begin
  perform set_config('app.actor', 'user:U_explicit', true);
  select count(*) into a0 from audit_log where table_name = 'transactions';
  n0 := pg_temp.sync_calls();
  v_id := finance_save_transaction(null, ea, '{"category":"演出票房","notes":"票","amount":10000,"excluded_members":[],"date":"2026-11-20"}'::jsonb);
  select count(*) into a1 from audit_log where table_name = 'transactions';
  if pg_temp.sync_calls() - n0 <> 1 then raise exception 'FAIL: finance_save_transaction（新增）應只重算 1 次（延後），實際 %', pg_temp.sync_calls() - n0; end if;
  if a1 - a0 <> 2 then raise exception 'FAIL: 稽核應恰好 2 筆（收入 INSERT、預留 INSERT），實際 %', a1 - a0; end if;
  if (select amount from transactions where show_id = ea and auto_generated and deleted_at is null) <> -300 then raise exception 'FAIL: 明確路徑預留應為 -300'; end if;

  n0 := pg_temp.sync_calls();
  perform finance_save_transaction(v_id, null, '{"category":"演出票房","notes":"票","amount":12000,"excluded_members":[],"date":"2026-11-20"}'::jsonb);
  select count(*) into a0 from audit_log where table_name = 'transactions';
  if pg_temp.sync_calls() - n0 <> 1 then raise exception 'FAIL: finance_save_transaction（編輯）應只重算 1 次'; end if;
  if a0 - a1 <> 2 then raise exception 'FAIL: 編輯後稽核應恰好 2 筆（收入 UPDATE、預留 UPDATE），實際 %', a0 - a1; end if;
  if (select amount from transactions where show_id = ea and auto_generated and deleted_at is null) <> -360 then raise exception 'FAIL: 明確路徑編輯後預留應為 -360'; end if;
  if not exists (select 1 from audit_log where table_name = 'transactions' and actor = 'user:U_explicit' and op = 'UPDATE'
                   and (new_values->>'auto_generated')::boolean and (new_values->>'amount')::numeric = -360) then
    raise exception 'FAIL: 預留的修改沒有以操作者身分記進稽核';
  end if;

  n0 := pg_temp.sync_calls();
  perform finance_import_transactions(('[{"show_id":"' || ea || '","category":"付費會員","notes":"匯","amount":1000,"date":"2026-11-21","excluded_members":[],"recorded_by":"應援匯入","oen_key":"oen:TRIG:income"}]')::jsonb);
  if pg_temp.sync_calls() - n0 <> 1 then raise exception 'FAIL: finance_import_transactions 應只重算 1 次'; end if;
  if (select amount from transactions where show_id = ea and auto_generated and deleted_at is null) <> -390 then raise exception 'FAIL: 匯入後預留應為 -390'; end if;

  n0 := pg_temp.sync_calls();
  perform finance_delete_transaction(v_id, 'U_explicit');
  if pg_temp.sync_calls() - n0 <> 1 then raise exception 'FAIL: finance_delete_transaction 應只重算 1 次'; end if;
  if (select amount from transactions where show_id = ea and auto_generated and deleted_at is null) <> -30 then raise exception 'FAIL: 刪除後預留應為 -30'; end if;

  n0 := pg_temp.sync_calls();
  perform finance_set_show_participants(ea, array['芭樂'], true);
  if pg_temp.sync_calls() - n0 <> 1 then raise exception 'FAIL: finance_set_show_participants 應只重算 1 次'; end if;
  if (select excluded_members from transactions where show_id = ea and auto_generated and deleted_at is null) <> array['芭樂'] then raise exception 'FAIL: 設定參與成員後預留應換分組'; end if;
  if (select count(*) from transactions where show_id = ea and auto_generated and deleted_at is null) <> 1 then raise exception 'FAIL: 明確路徑應只有一筆預留'; end if;

  -- 延後只在函式執行期間：finance_* 丟例外（被接住）之後，同一交易裡的直接寫入照常由 trigger 重算
  select id into v_res from transactions where show_id = ea and auto_generated and deleted_at is null;
  begin
    perform finance_delete_transaction(v_res, 'U_explicit');
    raise exception 'FAIL: 自動預留不該能用 finance_delete_transaction 刪除';
  exception when raise_exception then
    if sqlerrm like 'FAIL:%' then raise; end if;
  end;
  n0 := pg_temp.sync_calls();
  insert into transactions (show_id, category, amount, date, excluded_members) values (ea, '付費會員', 1000, '2026-11-22', array['芭樂']);
  if pg_temp.sync_calls() - n0 <> 1 then raise exception 'FAIL: finance_* 丟例外後，直接寫入應照常重算 1 次，實際 %', pg_temp.sync_calls() - n0; end if;
  if (select amount from transactions where show_id = ea and auto_generated and deleted_at is null) <> -60 then raise exception 'FAIL: 直接寫入後預留應為 -60'; end if;
end $$;

-- 12. finance_oen_approve（M1）：同一份核准資料分別在「關掉 0021 trigger（= PR 前行為）」與「開著 trigger」下執行，
--     比對預留稽核序列（含先後順序）、transactions 稽核總筆數、重算次數、最終預留，必須完全相同；重算次數 = 受影響專案數。
--     核准甲 f1 已有一筆收入（預留走 UPDATE），明細列 id 順序是 乙、甲、甲、乙、甲、甲（專案交錯，含 income／fee／refund、只有退款、排除成員）
begin;
set local app.actor = 'migration';
insert into transactions (show_id, category, amount, date) values ('00000000-0000-0000-0000-0000000000f1', '演出票房', 10000, '2026-11-01');
insert into oen_charges (id, charge_no, created_at_oen, paid_at, charge_type, status, payout_status, gross, fee, refund, net_received, net, raw, source_file)
overriding system value values
  (9101, 'TRG-9101', '2026-11-01 10:00+08', '2026-11-01 10:00+08', '單筆購買', '已付款', '未撥款', 3000,  90,    0, 2910, 2910, '{}', 'test'),
  (9102, 'TRG-9102', '2026-11-01 10:00+08', '2026-11-01 10:00+08', '單筆購買', '已付款', '未撥款', 5000, 150,    0, 4850, 4850, '{}', 'test'),
  (9103, 'TRG-9103', '2026-11-01 10:00+08', '2026-11-01 10:00+08', '單筆購買', '已付款', '未撥款', 2000,  60,  500, 1940, 1440, '{}', 'test'),
  (9104, 'TRG-9104', '2026-11-01 10:00+08', '2026-11-01 10:00+08', '定期會費', '已付款', '未撥款', 1000,  30, 1000,  970,  -30, '{}', 'test'),
  (9105, 'TRG-9105', '2026-11-01 10:00+08', '2026-11-01 10:00+08', '單筆購買', '已付款', '未撥款',    0,   0,  300,    0, -300, '{}', 'test'),
  (9106, 'TRG-9106', '2026-11-01 10:00+08', '2026-11-01 10:00+08', '單筆購買', '已付款', '未撥款', 4000, 120,    0, 3880, 3880, '{}', 'test');
insert into oen_charge_lines (id, charge_id, line_no, line_type, item_text, qty, list_amount, show_id, map_confidence, tx_category, gross, fee, refund, net, recon_batch)
overriding system value values
  (9101, 9101, 1, 'ticket',     '乙場', 1, 3000, '00000000-0000-0000-0000-0000000000f2', '確定', '演出票房', 3000,  90,    0, 2910, '2026-11-10'),
  (9102, 9102, 1, 'ticket',     '甲場', 1, 5000, '00000000-0000-0000-0000-0000000000f1', '確定', '演出票房', 5000, 150,    0, 4850, '2026-11-11'),
  (9103, 9103, 1, 'ticket',     '甲場', 1, 2000, '00000000-0000-0000-0000-0000000000f1', '確定', '演出票房', 2000,  60,  500, 1440, '2026-11-12'),
  (9104, 9104, 1, 'membership', '乙會員', 1, 1000, '00000000-0000-0000-0000-0000000000f2', '確定', '付費會員', 1000, 30, 1000, -30, '2026-11-13'),
  (9105, 9105, 1, 'ticket',     '甲退款', 1,  300, '00000000-0000-0000-0000-0000000000f1', '確定', '演出票房',    0,   0,  300, -300, '2026-11-14'),
  (9106, 9106, 1, 'ticket',     '甲場', 1, 4000, '00000000-0000-0000-0000-0000000000f1', '確定', '演出票房', 4000, 120,    0, 3880, '2026-11-15');
commit;

create function pg_temp.oen_run() returns jsonb language plpgsql as $$
declare
  f1 constant uuid := '00000000-0000-0000-0000-0000000000f1';
  f2 constant uuid := '00000000-0000-0000-0000-0000000000f2';
  a0 bigint;
  n0 bigint;
  res jsonb;
begin
  perform set_config('app.actor', 'user:U_oen', true);
  select coalesce(max(id), 0) into a0 from audit_log;
  n0 := pg_temp.sync_calls();
  perform finance_oen_approve('[{"line_id":9101,"excluded_members":[]},{"line_id":9102,"excluded_members":[]},{"line_id":9103,"excluded_members":[]},
                                {"line_id":9104,"excluded_members":[]},{"line_id":9105,"excluded_members":[]},{"line_id":9106,"excluded_members":["芭樂"]}]'::jsonb, '測試核准');
  select jsonb_build_object(
    'calls', pg_temp.sync_calls() - n0,
    'reserve_audit', (select coalesce(jsonb_agg(jsonb_build_array(a.op, coalesce(a.new_values, a.old_values)->>'show_id',
                                                                  coalesce(a.new_values, a.old_values)->'excluded_members',
                                                                  a.new_values->'amount') order by a.id), '[]')
                        from audit_log a where a.id > a0 and a.table_name = 'transactions'
                         and coalesce(a.new_values, a.old_values)->>'category' = '稅務預留'),
    'tx_audit', (select count(*) from audit_log a where a.id > a0 and a.table_name = 'transactions'),
    'reserves', (select jsonb_agg(jsonb_build_array(t.show_id, t.excluded_members, t.amount, t.date) order by t.show_id, t.excluded_members)
                   from transactions t where t.show_id in (f1, f2) and t.auto_generated and t.category = '稅務預留' and t.deleted_at is null)
  ) into res;
  return res;
end $$;

do $$
declare
  v_off jsonb;
  v_on  jsonb;
  v_real jsonb;
begin
  -- (1) 關掉 0021 的三個 trigger（= PR 前）跑一次，記下結果後回滾
  begin
    alter table transactions disable trigger transactions_sync_tax_reserve_ins;
    alter table transactions disable trigger transactions_sync_tax_reserve_upd;
    alter table transactions disable trigger transactions_sync_tax_reserve_del;
    v_off := pg_temp.oen_run();
    raise exception using errcode = 'P0099', message = 'rollback';
  exception when sqlstate 'P0099' then null; end;
  -- (2) 開著 trigger 跑一次，記下結果後回滾
  begin
    v_on := pg_temp.oen_run();
    raise exception using errcode = 'P0099', message = 'rollback';
  exception when sqlstate 'P0099' then null; end;
  raise notice '12. PR 前（無 trigger）：%', v_off;
  raise notice '12. 開著 trigger：      %', v_on;
  if v_on is distinct from v_off then
    raise exception 'FAIL: finance_oen_approve 開著 trigger 的稽核／重算次數／結果與 PR 前不同'
      using detail = format('PR 前 %s；現在 %s', v_off, v_on);
  end if;
  -- PR 前的行為本身也要符合預期（避免兩邊一起錯）：2 個專案各重算 1 次、依 show_id 排序（甲先乙後）、每個預留只寫 1 次
  if (v_on->>'calls')::int <> 2 then raise exception 'FAIL: 重算次數應 = 受影響專案數 2，實際 %', v_on->>'calls'; end if;
  -- 同一專案內各分組的寫入先後由 finance_sync_tax_reserve 決定（0019 只保證軟刪除在前），所以分組間不比順序；
  -- 專案間的順序要是 show_id 排序：甲的稽核全部在乙之前
  if (select jsonb_agg(e order by e::text) from jsonb_array_elements(v_on->'reserve_audit') e)
     <> (select jsonb_agg(e order by e::text) from jsonb_array_elements(
           '[["UPDATE","00000000-0000-0000-0000-0000000000f1",[],-486],
             ["INSERT","00000000-0000-0000-0000-0000000000f1",["芭樂"],-120],
             ["INSERT","00000000-0000-0000-0000-0000000000f2",[],-90]]'::jsonb) e) then
    raise exception 'FAIL: 預留稽核應恰好為 甲 UPDATE -486、甲（排除芭樂）INSERT -120、乙 INSERT -90 各一筆，實際 %', v_on->'reserve_audit';
  end if;
  if (select max(i) from jsonb_array_elements(v_on->'reserve_audit') with ordinality x(e, i) where e->>1 = '00000000-0000-0000-0000-0000000000f1')
     > (select min(i) from jsonb_array_elements(v_on->'reserve_audit') with ordinality x(e, i) where e->>1 = '00000000-0000-0000-0000-0000000000f2') then
    raise exception 'FAIL: 重算應依 show_id 排序（甲先乙後），明細列順序是乙先';
  end if;
  -- 收入 5＋手續費 5＋退款 3 = 13 筆新收支，加上 3 筆預留 = 16 筆 transactions 稽核（明細列的稽核在另一張表）
  if (v_on->>'tx_audit')::int <> 16 then raise exception 'FAIL: transactions 稽核應為 16 筆，實際 %', v_on->>'tx_audit'; end if;
  -- 甲：全員 10000＋5000＋2000−500−300 = 16200 → -486（日期 = 最新計入列 2026-11-14 的退款）；排除芭樂 4000 → -120；乙：3000＋1000−1000 = 3000 → -90
  if v_on->'reserves' <> '[["00000000-0000-0000-0000-0000000000f1",[],-486,"2026-11-14"],
                           ["00000000-0000-0000-0000-0000000000f1",["芭樂"],-120,"2026-11-15"],
                           ["00000000-0000-0000-0000-0000000000f2",[],-90,"2026-11-13"]]'::jsonb then
    raise exception 'FAIL: 核准後預留不對：%', v_on->'reserves';
  end if;

  -- (3) 真的核准（留下資料給 11. 全庫核對），結果要與上面相同
  v_real := pg_temp.oen_run();
  if v_real is distinct from v_on then raise exception 'FAIL: 實際核准結果與演練不同：%', v_real; end if;
end $$;

-- 13. finance_import_transactions 部分略過（M1）：匯入甲 f3 的列全部是重複（略過）、匯入乙 f4 有新列，p_rows 裡乙排在前面。
--     重算只在最後各一次（共 2 次，不是 trigger 1 次＋迴圈 2 次）、依 show_id 排序（甲先乙後）。
--     先讓甲的預留過期（關掉 trigger 改金額），甲的重算才會留下一筆稽核，可以看出兩個專案的重算先後。
begin;
set local app.actor = 'migration';
select finance_import_transactions('[{"show_id":"00000000-0000-0000-0000-0000000000f3","category":"演出票房","amount":10000,"date":"2026-11-01","oen_key":"oen:IMP-X:income"},
                                     {"show_id":"00000000-0000-0000-0000-0000000000f4","category":"演出票房","amount":2000,"date":"2026-11-01","oen_key":"oen:IMP-Y1:income"}]'::jsonb) is not null as imported \gset
alter table transactions disable trigger transactions_sync_tax_reserve_upd;
update transactions set amount = -1 where show_id = '00000000-0000-0000-0000-0000000000f3' and auto_generated and deleted_at is null;
alter table transactions enable trigger transactions_sync_tax_reserve_upd;
commit;
do $$
declare
  f3 constant uuid := '00000000-0000-0000-0000-0000000000f3';
  f4 constant uuid := '00000000-0000-0000-0000-0000000000f4';
  a0 bigint;
  n0 bigint;
  v_res jsonb;
  v_seq jsonb;
begin
  perform set_config('app.actor', 'user:U_import', true);
  select max(id) into a0 from audit_log;
  n0 := pg_temp.sync_calls();
  v_res := finance_import_transactions('[{"show_id":"00000000-0000-0000-0000-0000000000f4","category":"演出票房","amount":3000,"date":"2026-11-02","oen_key":"oen:IMP-Y2:income"},
                                         {"show_id":"00000000-0000-0000-0000-0000000000f3","category":"演出票房","amount":10000,"date":"2026-11-01","oen_key":"oen:IMP-X:income"}]'::jsonb);
  if v_res <> '{"inserted":1,"skipped":1}'::jsonb then raise exception 'FAIL: 部分略過前提不對：%', v_res; end if;
  if pg_temp.sync_calls() - n0 <> 2 then raise exception 'FAIL: 部分略過的匯入應只重算 2 次（最後各一次），實際 %', pg_temp.sync_calls() - n0; end if;
  select jsonb_agg(jsonb_build_array(a.new_values->>'show_id', a.new_values->'amount') order by a.id) into v_seq
    from audit_log a where a.id > a0 and a.table_name = 'transactions' and a.new_values->>'category' = '稅務預留';
  if v_seq <> jsonb_build_array(jsonb_build_array(f3::text, -300), jsonb_build_array(f4::text, -150)) then
    raise exception 'FAIL: 重算應依 show_id 排序（甲 -300 先、乙 -150 後）各寫一次，實際 %', v_seq;
  end if;
end $$;

-- 14. 小缺口：0 列語句、INSERT … ON CONFLICT DO UPDATE、從別的 trigger 寫 transactions（N1）
do $$
declare
  ec constant uuid := '00000000-0000-0000-0000-0000000000ec';
  n0 bigint;
begin
  perform set_config('app.actor', 'user:U_trigger', true);
  -- 0 列：不重算、不報錯
  n0 := pg_temp.sync_calls();
  update transactions set amount = amount + 1 where false;
  delete from transactions where false;
  insert into transactions (show_id, category, amount, date) select ec, '演出票房', 1, '2026-11-01' where false;
  if pg_temp.sync_calls() - n0 <> 0 then raise exception 'FAIL: 0 列語句不該重算'; end if;

  -- ON CONFLICT DO UPDATE：只撞到既有列 → INSERT trigger 的 transition table 是空的，只有 UPDATE trigger 重算 1 次
  insert into transactions (show_id, category, amount, date, oen_key) values (ec, '演出票房', 1000, '2026-11-01', 'oen:UPS-1:income');
  if (select amount from transactions where show_id = ec and auto_generated and deleted_at is null) <> -30 then raise exception 'FAIL: ON CONFLICT 前提：預留應為 -30'; end if;
  n0 := pg_temp.sync_calls();
  insert into transactions (show_id, category, amount, date, oen_key) values (ec, '演出票房', 1000, '2026-11-01', 'oen:UPS-1:income')
    on conflict (oen_key) where oen_key is not null do update set amount = 2000;
  if pg_temp.sync_calls() - n0 <> 1 then raise exception 'FAIL: 只撞既有列的 ON CONFLICT DO UPDATE 應重算 1 次，實際 %', pg_temp.sync_calls() - n0; end if;
  if (select amount from transactions where show_id = ec and auto_generated and deleted_at is null) <> -60 then raise exception 'FAIL: ON CONFLICT DO UPDATE 後預留應為 -60'; end if;
  -- 一列新增＋一列撞到更新：INSERT、UPDATE 兩個 trigger 各重算 1 次（同專案 2 次，冪等），結果正確
  n0 := pg_temp.sync_calls();
  insert into transactions (show_id, category, amount, date, oen_key) values
    (ec, '演出票房', 1000, '2026-11-01', 'oen:UPS-1:income'), (ec, '演出票房', 500, '2026-11-02', 'oen:UPS-2:income')
    on conflict (oen_key) where oen_key is not null do update set amount = 3000;
  if pg_temp.sync_calls() - n0 <> 2 then raise exception 'FAIL: 混合的 ON CONFLICT DO UPDATE 應由 INSERT、UPDATE trigger 各重算 1 次，實際 %', pg_temp.sync_calls() - n0; end if;
  if (select amount from transactions where show_id = ec and auto_generated and deleted_at is null) <> -105
     or (select date from transactions where show_id = ec and auto_generated and deleted_at is null) <> date '2026-11-02' then
    raise exception 'FAIL: 混合 ON CONFLICT 後預留應為 2026-11-02 的 -105（3000＋500）';
  end if;
end $$;

-- 14b. 從別的 trigger 寫 transactions（拿掉 pg_trigger_depth() > 1 保護後會重算）
create table pg_temp.tx_feed (show_id uuid, amount numeric);
create function pg_temp.tx_feed_insert() returns trigger language plpgsql as $$
begin
  insert into transactions (show_id, category, amount, date) values (new.show_id, '演出票房', new.amount, '2026-11-03');
  return new;
end $$;
create trigger tx_feed_insert after insert on pg_temp.tx_feed for each row execute function pg_temp.tx_feed_insert();
begin;
set local app.actor = 'user:U_trigger';
insert into pg_temp.tx_feed values ('00000000-0000-0000-0000-0000000000eb', 7000);
do $$
begin
  if (select amount from transactions where show_id = '00000000-0000-0000-0000-0000000000eb' and auto_generated and deleted_at is null) is distinct from -210::numeric then
    raise exception 'FAIL: 從別的 trigger 寫入收入，也要重算出 -210';
  end if;
end $$;
commit;

-- 15. 簽章比對的字界（第二次審查 S-3）：0021 用只看 ASCII 的 (^|[^A-Za-z0-9_])，不用跟著 ctype 走的 \m。
--   15a. 直接拿 0021 的兩個樣式比對假的堆疊文字：中日文緊接在簽章前（翻譯沒有空白）、帶 schema 前綴都要比得到；
--        前面接英數或底線（別的函式名稱）不能比到。不需要任何語系，一定會跑。
do $$
declare
  v_src text := (select prosrc from pg_proc where proname = 'transactions_sync_tax_reserve');
  c_syncing  text := (regexp_match(v_src, 'c_syncing\s+constant text := ''([^'']*)'''))[1];
  c_deferred text := (regexp_match(v_src, 'c_deferred\s+constant text := ''([^'']*)'''))[1];
begin
  if c_syncing is null or c_deferred is null then raise exception 'FAIL: 0021 找不到 c_syncing／c_deferred 常數'; end if;
  if strpos(c_syncing, '\m') > 0 or strpos(c_deferred, '\m') > 0 then raise exception 'FAIL: 簽章字界不該再用 \m（跟著 ctype，非英文翻譯下會比不到）'; end if;
  if not ('PL/pgSQL 函數finance_sync_tax_reserve(uuid) 第 12 行' ~ c_syncing) then raise exception 'FAIL: 中文緊接簽章時 c_syncing 應比得到'; end if;
  if not ('PL/pgSQL関数finance_oen_approve(jsonb,text)の12行目' ~ c_deferred) then raise exception 'FAIL: 日文緊接簽章時 c_deferred 應比得到'; end if;
  if not ('PL/pgSQL function public.finance_save_transaction(uuid,uuid,jsonb) line 3' ~ c_deferred) then raise exception 'FAIL: 帶 schema 的簽章應比得到'; end if;
  if not ('finance_sync_tax_reserve(uuid) line 1' ~ c_syncing) then raise exception 'FAIL: 字串開頭的簽章應比得到'; end if;
  if 'function my_finance_sync_tax_reserve(uuid) line 1' ~ c_syncing or 'function xfinance_import_transactions(jsonb) line 1' ~ c_deferred
     or 'function 2finance_delete_transaction(uuid,text) line 1' ~ c_deferred then
    raise exception 'FAIL: 簽章前接英數或底線（別的函式）不該比到';
  end if;
end $$;

--   15b. 切到一個已安裝的非英文 lc_messages（測試以 superuser 跑），再驗證直接 INSERT 與 finance_save_transaction 的重算次數；
--        都沒安裝就略過（只印 NOTICE，不算失敗）。set_config(…, true) 只在這個 DO 的交易內有效。
begin;
set local app.actor = 'migration';
insert into shows (id, name, type) values ('00000000-0000-0000-0000-0000000000ed', '觸發測試：非英文語系', 'special');
commit;
do $$
declare
  ed constant uuid := '00000000-0000-0000-0000-0000000000ed';
  v_loc text;
  v_used text;
  v_ctx text;
  n0 bigint;
begin
  foreach v_loc in array array['zh_TW.UTF-8', 'zh_TW.utf8', 'zh_CN.UTF-8', 'zh_CN.utf8', 'ja_JP.UTF-8', 'ja_JP.utf8',
                               'ko_KR.UTF-8', 'ko_KR.utf8', 'de_DE.UTF-8', 'de_DE.utf8', 'fr_FR.UTF-8', 'fr_FR.utf8'] loop
    begin
      perform set_config('lc_messages', v_loc, true);
      v_used := v_loc;
      exit;
    exception when invalid_parameter_value then
      null;  -- 這個語系沒安裝，試下一個
    end;
  end loop;
  if v_used is null then
    raise notice '15b. 略過：沒有安裝可用的非英文語系（lc_messages）';
    return;
  end if;
  get diagnostics v_ctx = pg_context;
  raise notice '15b. lc_messages = %；堆疊文字：%', v_used, v_ctx;

  perform set_config('app.actor', 'user:U_trigger', true);
  n0 := pg_temp.sync_calls();
  insert into transactions (show_id, category, amount, date) values (ed, '演出票房', 10000, '2026-11-01');
  if pg_temp.sync_calls() - n0 <> 1 then raise exception 'FAIL: lc_messages=% 下一筆直接 INSERT 應重算 1 次，實際 %', v_used, pg_temp.sync_calls() - n0; end if;
  if (select count(*) from transactions where show_id = ed and auto_generated and deleted_at is null) <> 1
     or (select amount from transactions where show_id = ed and auto_generated and deleted_at is null) <> -300 then
    raise exception 'FAIL: lc_messages=% 下直接 INSERT 後應有一筆 -300 預留', v_used;
  end if;
  n0 := pg_temp.sync_calls();
  perform finance_save_transaction(null, ed, '{"category":"演出票房","notes":"票","amount":5000,"excluded_members":[],"date":"2026-11-02"}'::jsonb);
  if pg_temp.sync_calls() - n0 <> 1 then raise exception 'FAIL: lc_messages=% 下 finance_save_transaction 應只重算 1 次（延後），實際 %', v_used, pg_temp.sync_calls() - n0; end if;
  if (select count(*) from transactions where show_id = ed and auto_generated and deleted_at is null) <> 1
     or (select amount from transactions where show_id = ed and auto_generated and deleted_at is null) <> -450 then
    raise exception 'FAIL: lc_messages=% 下 finance_save_transaction 後應只有一筆 -450 預留', v_used;
  end if;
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
