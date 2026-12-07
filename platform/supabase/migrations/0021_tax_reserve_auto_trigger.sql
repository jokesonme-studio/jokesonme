-- 0021 稅務預留自動重算 trigger（change tax-reserve-auto-trigger；Jesse 2026-12-07 要求）
-- 最後更新：2026-12-07（Claude Code（Claude Opus 5.5）協助）
-- 修改摘要：
--   原本 3% 稅務預留只在 finance_* 函式（finance_save_transaction、finance_import_transactions、finance_delete_transaction、
--   finance_set_show_participants、finance_oen_approve）裡明確呼叫 finance_sync_tax_reserve 才會重算；
--   直接對 transactions 寫入（整批匯入、直接 SQL、補記退款、改分類）不會更新預留，2026-12-07 因此有 8 個專案少算或多算。
--   現在在 transactions 掛三個 AFTER … FOR EACH STATEMENT trigger（INSERT／UPDATE／DELETE 各一個，
--   PostgreSQL 的 transition table trigger 不能一個掛多個事件），共用 transactions_sync_tax_reserve()：
--     1. 從 transition table（NEW TABLE／OLD TABLE）找出這個語句「影響到預留」的專案，每個專案只重算一次
--        （100 筆同專案的批次 INSERT 只呼叫一次 finance_sync_tax_reserve）。
--        - INSERT／DELETE：寫入的列不是自動預留列，就算影響（收入、退款、支出都算，交給重算決定結果）。
--        - UPDATE：新舊任一版本不是自動預留列，而且 show_id、category、amount、date、excluded_members、
--          是否已刪除（deleted_at is null）、auto_generated 至少一項改變，就算影響；舊、新專案都重算。
--          只改備註、墊款人等不影響預留的欄位不會重算。軟刪除與還原就是 deleted_at 的改變，一樣涵蓋。
--        - 重算以專案為單位、會一次算完該專案所有分組與年度（0019），所以改日期跨年、改排除成員都只需重算該專案。
--     2. 不遞迴，兩道保護：(a) 自動預留列（category = '稅務預留' 且 auto_generated）本身的寫入不算影響；
--        (b) pg_trigger_depth() > 1 直接結束：finance_sync_tax_reserve 在這個 trigger 裡寫預留列時會再觸發同一個 trigger，
--        那時深度一定 > 1。目前沒有別的 trigger 會寫 transactions；之後若新增會寫 transactions 的 trigger，要回來檢查這條。
--     3. 已不存在的專案（同一語句裡連專案一起刪掉，例如 with d as (delete from transactions …) delete from shows …）
--        直接略過，不呼叫會丟錯的 finance_sync_tax_reserve，不擋合法刪除。
--        transactions.show_id 對 shows 是預設的 NO ACTION（0006），專案還有收支時本來就刪不掉，不會有級聯刪除收支的情況。
--     4. 依專案 id 排序逐一重算（與 finance_import_transactions 取 advisory lock 的順序相同，避免互等）。
--   SECURITY DEFINER（set search_path = public, pg_temp）：重算必須看得到該專案「全部」的列。
--   若以呼叫者身分執行，日後有受 RLS 限制的角色可以寫 transactions 時，重算只看得到部分列，反而會把預留算錯或軟刪除；
--   沒有 finance_sync_tax_reserve 執行權的角色寫入也會整筆失敗。改以函式擁有者執行，權限放大的範圍只限於
--   「對呼叫者剛剛確實寫到的專案，跑一次既有的冪等重算」，呼叫者無法指定其他專案或參數。
--   函式收回 public／anon／authenticated／service_role 的 execute：trigger 觸發時不檢查 execute，沒有人需要直接呼叫它。
--   稽核：預留列的新增／修改仍由 audit_row（逐列 trigger）記錄，actor 一樣取自這次請求（app.actor／x-actor）；
--   finance_* 函式裡原本的明確呼叫保留，trigger 先重算過，明確呼叫時已無差異、不會寫入，所以稽核紀錄與以前相同、沒有多出雜訊。
--   不改 finance_sync_tax_reserve 的計算規則；不新增資料表；不更新、不刪除、不重算任何既有資料列。
--   正式庫 2026-12-07 發現的 8 個專案，套用後由人另外手動呼叫 finance_sync_tax_reserve 重算。

create or replace function transactions_sync_tax_reserve() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_shows uuid[];
  v_show  uuid;
begin
  -- 保護 (b)：finance_sync_tax_reserve 在本 trigger 裡寫預留列時會再觸發，深度 > 1，直接結束
  if pg_trigger_depth() > 1 then
    return null;
  end if;

  -- transition table 只在自己的事件存在（INSERT 沒有 old_rows），所以三種事件分開查
  -- 保護 (a)：自動預留列（category = '稅務預留' 且 auto_generated）本身的寫入不算影響
  if tg_op = 'INSERT' then
    select array_agg(distinct n.show_id) into v_shows
      from new_rows n where not (n.auto_generated and n.category = '稅務預留');
  elsif tg_op = 'DELETE' then
    select array_agg(distinct o.show_id) into v_shows
      from old_rows o where not (o.auto_generated and o.category = '稅務預留');
  else
    -- UPDATE：依 id 對應新舊兩版（full join：萬一 id 被改，兩邊都當成有改變）；舊、新專案都重算
    select array_agg(distinct s.show_id) into v_shows
      from old_rows o
      full join new_rows n on n.id = o.id
     cross join lateral (values (o.show_id), (n.show_id)) as s(show_id)
     where s.show_id is not null
       -- 新舊任一版本不是自動預留列
       and not (coalesce(o.auto_generated and o.category = '稅務預留', true)
                and coalesce(n.auto_generated and n.category = '稅務預留', true))
       -- 影響預留的欄位有改（軟刪除／還原 = 是否已刪除改變）
       and (o.show_id, o.category, o.amount, o.date, o.excluded_members, o.deleted_at is null, o.auto_generated)
           is distinct from
           (n.show_id, n.category, n.amount, n.date, n.excluded_members, n.deleted_at is null, n.auto_generated);
  end if;

  -- 依專案 id 排序逐一重算；同一語句同一專案只算一次；專案已不存在就略過（finance_sync_tax_reserve 會丟錯）
  for v_show in
    select x from unnest(v_shows) as x
     where exists (select 1 from shows s where s.id = x)
     order by x
  loop
    perform finance_sync_tax_reserve(v_show);
  end loop;
  return null;
end $$;

comment on function transactions_sync_tax_reserve() is
  '0021：transactions 寫入後（statement-level），對受影響的專案各呼叫一次 finance_sync_tax_reserve；自動預留列本身的寫入與巢狀觸發不重算';

-- 只能由 trigger 觸發；不給任何應用角色直接呼叫
revoke all on function transactions_sync_tax_reserve() from public, anon, authenticated, service_role;

-- transition table 的 trigger 一個只能掛一個事件：拆三個，共用同一個函式（transition table 名稱在三個 trigger 統一）
drop trigger if exists transactions_sync_tax_reserve_ins on transactions;
create trigger transactions_sync_tax_reserve_ins after insert on transactions
  referencing new table as new_rows
  for each statement execute function transactions_sync_tax_reserve();

drop trigger if exists transactions_sync_tax_reserve_upd on transactions;
create trigger transactions_sync_tax_reserve_upd after update on transactions
  referencing old table as old_rows new table as new_rows
  for each statement execute function transactions_sync_tax_reserve();

drop trigger if exists transactions_sync_tax_reserve_del on transactions;
create trigger transactions_sync_tax_reserve_del after delete on transactions
  referencing old table as old_rows
  for each statement execute function transactions_sync_tax_reserve();

insert into _migrations (name) values ('0021_tax_reserve_auto_trigger') on conflict do nothing;
