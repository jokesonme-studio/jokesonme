-- 0021 稅務預留自動重算 trigger（change tax-reserve-auto-trigger；Jesse 2026-12-07 要求）
-- 最後更新：2026-12-07（Claude Code（Claude Opus 5.5）協助）
-- 修改摘要：
--   原本 3% 稅務預留只在 finance_* 函式（finance_save_transaction、finance_import_transactions、finance_delete_transaction、
--   finance_set_show_participants、finance_oen_approve）裡明確呼叫 finance_sync_tax_reserve 才會重算；
--   直接對 transactions 寫入（整批匯入、直接 SQL、補記退款、改分類）不會更新預留，2026-12-07 因此有 8 個專案少算或多算。
--   現在在 transactions 掛三個 AFTER … FOR EACH STATEMENT trigger（INSERT／UPDATE／DELETE 各一個，
--   PostgreSQL 的 transition table trigger 不能一個掛多個事件），共用 transactions_sync_tax_reserve()。
--
--   【第一次審查後修正（_review REVIEW1：M1、S1、S2、N1–N4）】
--   M1 finance_* 函式「延後」：上一版每個語句結束都重算、取 advisory lock。finance_oen_approve 逐列各 insert 一次，
--      同一專案核准 5 筆就寫 1 筆預留 INSERT＋9 筆 UPDATE 稽核、重算 16 次（實測；以前 1 筆、1 次），
--      取鎖順序也從「最後依 show_id 排序」變成「語句順序」，會死鎖（oen_approve 明細順序相反、finance_import 部分略過）。
--      現在 trigger 發現自己是在下列 finance_* 函式裡觸發的，就直接結束，交給函式最後原本就有的
--      「依 show_id 排序逐一 finance_sync_tax_reserve」：稽核筆數、重算次數、取鎖順序都與 0021 之前完全相同。
--        finance_oen_approve(jsonb,text)、finance_import_transactions(jsonb)、finance_save_transaction(uuid,uuid,jsonb)、
--        finance_delete_transaction(uuid,text)、finance_set_show_participants(uuid,text[],boolean)
--      （查過全部 migration：會寫 transactions 的函式只有這五個加 finance_sync_tax_reserve；0015 的
--       finance_oen_backfill_historical 與其他 finance_oen_* 只寫 oen_charge_lines，不需延後。）
--   S1 防遞迴改成「finance_sync_tax_reserve 正在寫」：它寫預留列時 trigger 直接結束；除此之外，預留列本身的寫入
--      （直接改金額／日期／排除成員／專案、軟刪除、硬刪除、新增假的自動預留、一般列與自動預留列互轉）也算影響，
--      新舊專案都重算、自我修復。重算時外層沒有進行到一半的 finance_sync_tax_reserve（它在堆疊上時 trigger 不做事），
--      所以不會重複 INSERT、不會撞 transactions_auto_reserve_uq。
--      直接寫入本身就違反唯一索引時（例如在已有預留的分組年度再塞一筆自動預留），那個語句照常失敗，不會被 trigger 吞掉。
--   N1 拿掉 pg_trigger_depth() > 1：遞迴已由上一點擋住；保留它只會讓「從別的 trigger 寫 transactions」悄悄不重算。
--
--   【第二次審查後修正（pr25-rereview：S-1、S-3）】
--   S-1 正式庫套用步驟改成「先改兩筆周邊成本分類，再跑 check 列清單」，補上直接 SQL 改分類要帶 actor、
--      最後檢查不是 0 時的處理；與 proposal.md、tasks.md 統一（見【套用與維運注意】）。
--   S-3 簽章比對的字界由 \m 改成只看 ASCII 的 (^|[^A-Za-z0-9_])，不受 ctype／lc_messages 翻譯影響（見下面說明）。
--
--   「在哪個函式裡」怎麼判斷：用 GET DIAGNOSTICS … PG_CONTEXT 取得目前的呼叫堆疊，比對函式簽章。
--      堆疊跟著函式呼叫走，函式結束、巢狀呼叫結束、例外回滾後自然就不在堆疊上，不需要還原任何狀態。
--      沒採用審查建議的 `alter function … set app.tax_reserve_deferred = 'on'`：本機實測 PostgreSQL 15 以後
--      非 superuser 對自訂（placeholder）參數下 ALTER FUNCTION … SET 會得到 permission denied to set parameter，
--      必須由 superuser 先 GRANT SET ON PARAMETER；Supabase 跑 migration 的 postgres 角色不是 superuser，正式庫套用會失敗。
--      另外 create or replace function 會清掉函式的 SET 子句，日後有人改寫這些函式時旗標會悄悄消失；比對簽章沒有這個問題。
--      只比對簽章本身（例如 finance_oen_approve(jsonb,text)），不比對前後的 "PL/pgSQL function … line …" 字樣，
--      因為那些字會隨 lc_messages 翻譯。簽章若改了（加參數、改名），要回來改下面的 c_deferred，測試會抓到。
--      簽章前面的字界用 (^|[^A-Za-z0-9_])，只看 ASCII，不用 \m（第二次審查 S-3）：\m 的「字元類字元」跟著資料庫 ctype 走，
--      en_US.UTF-8／C.UTF-8／ICU 下中日文字元也算，若某個翻譯把「函數」直接接在簽章前面（中間沒有空白），\m 就不成立、
--      比對不到，延後或防遞迴會悄悄失效。ASCII 字界不受語系影響；`.` 不在集合內，帶 schema 的 public.finance_… 仍比得到。
--      已知限制：堆疊文字也含外層 SQL 語句原文；若有人在 DO 區塊的語句原文裡刻意寫出上述簽章字串，該語句會被當成延後而不重算
--      （與手動 set session_replication_role 一樣屬於刻意繞過，不是安全邊界）。
--
--   其餘規則：
--     1. 從 transition table（NEW TABLE／OLD TABLE）找出這個語句「影響到預留」的專案，每個專案只重算一次
--        （100 筆同專案的批次 INSERT 只呼叫一次 finance_sync_tax_reserve）。
--        - INSERT／DELETE：寫入的每一列都算影響（含自動預留列）。
--        - UPDATE：show_id、category、amount、date、excluded_members、是否已刪除（deleted_at is null）、auto_generated
--          至少一項改變就算影響；舊、新專案都重算。只改備註、墊款人等不影響預留的欄位不重算。軟刪除與還原一樣涵蓋。
--        - INSERT … ON CONFLICT DO UPDATE 會各觸發一次 INSERT 與 UPDATE trigger，各自只含真的新增／更新的列。
--        - 0 列的語句不重算。
--        - 重算以專案為單位、會一次算完該專案所有分組與年度（0019），所以改日期跨年、改排除成員都只需重算該專案。
--     2. 已不存在的專案（同一語句裡連專案一起刪掉）直接略過，不呼叫會丟錯的 finance_sync_tax_reserve，不擋合法刪除。
--        transactions.show_id 對 shows 是預設的 NO ACTION（0006），專案還有收支時本來就刪不掉，不會有級聯刪除收支的情況。
--     3. 一個語句內依專案 id 排序逐一重算。注意：直接 SQL 的多語句交易（begin; update 專案 Y; update 專案 X; commit;）
--        會依語句順序取各專案的 advisory lock、持有到 commit，可能與同時進行的 finance_* 互等而由 PostgreSQL 判定死鎖
--        （其中一方整筆回滾，不會寫壞資料）。維運腳本請一個語句寫完，或依專案 id 排序寫。
--   SECURITY DEFINER（set search_path = public, pg_temp）：重算必須看得到該專案「全部」的列。
--   若以呼叫者身分執行，日後有受 RLS 限制的角色可以寫 transactions 時，重算只看得到部分列，反而會把預留算錯或軟刪除；
--   沒有 finance_sync_tax_reserve 執行權的角色寫入也會整筆失敗。改以函式擁有者執行，權限放大的範圍只限於
--   「對呼叫者剛剛確實寫到的專案，跑一次既有的冪等重算」，呼叫者無法指定其他專案或參數。
--   N4 已知理論風險：以擁有者身分寫預留列時若撞唯一索引，錯誤訊息會帶出 (show_id, excluded_members, year)，
--      對受 RLS 限制的角色等於洩漏一點看不到的資料。目前沒有受 RLS 限制的寫入角色，不處理。
--   函式收回 public／anon／authenticated／service_role 的 execute：trigger 觸發時不檢查 execute，沒有人需要直接呼叫它。
--   稽核：預留列的新增／修改仍由 audit_row（逐列 trigger）記錄，actor 一樣取自這次請求（app.actor／x-actor）。
--   不改 finance_sync_tax_reserve 與任何 finance_* 函式的定義；不新增資料表；不更新、不刪除、不重算任何既有資料列。
--
--   【套用與維運注意】
--   N3 不會經過 trigger 的寫入：session_replication_role = replica（pg_dump／pg_restore 還原、部分匯入工具）、
--      alter table … disable trigger。這類匯入完要手動重算（見下一點）。
--   S2 手動重算：在交易裡先 `set local app.actor = '<維運 actor，例如 migration 或 user:…>'`，再逐專案
--      `select finance_sync_tax_reserve('<show_id>')`；沒設 actor 時 audit_row 會丟 missing actor。
--   正式庫套用步驟（與 openspec/changes/tax-reserve-auto-trigger 的 proposal.md、tasks.md 4.2–4.5 相同；第二次審查 S-1）：
--     1. 套用前：先把兩筆周邊成本從「周邊商品」改成支出（直接 SQL 要在交易內先 `set local app.actor = '<維運 actor>'`，
--        否則 audit_row 會丟 missing actor；或用平台畫面 = finance_save_transaction）。改完後立刻對正式庫跑完整的
--        scripts/check-tax-reserves.mts，列出「所有」需調整的專案（不只先前的 8 個）並留存清單；改分類造成的預留差異會在清單上。
--     2. 離峰套用 npm run db:migrate（見下面 N2）。
--     3. 同一個維運窗口：交易內 `set local app.actor = 'migration'`（或明確維運 actor），依 show_id 排序對清單上的專案
--        逐一 finance_sync_tax_reserve 後 commit。
--     4. 再跑一次 check-tax-reserves.mts，確認 0 個需要調整；若不是 0，對新列出的專案重跑第 3 步並調查原因，直到為 0。
--     不在套用後立刻重算的專案，會在之後某次無關的寫入時被自動校正，稽核記在那位操作者名下。這支 migration 不改任何資料。
--   N2 鎖：drop／create trigger 會短暫對 transactions 取 ACCESS EXCLUSIVE／SHARE ROW EXCLUSIVE。npm run db:migrate 是
--      psql -1（整支一個交易，drop 與 create 之間沒有空窗）；下面用 set_config(…, true)（等同 set local）設 lock_timeout = 5s，
--      只在這支 migration 的交易內有效、不影響後續 migration；拿不到鎖就整支回滾，稍後重跑即可。建議離峰套用。
--      已套過舊版 0021 的開發庫：db:migrate 會因 _migrations 已有紀錄而略過，請手動 `psql -1 -f` 這支檔案（可重跑）。

-- 只在 psql -1（db:migrate）的交易內生效；單獨執行（autocommit）時這個 DO 結束就失效，不影響任何東西
do $$ begin perform set_config('lock_timeout', '5s', true); end $$;

create or replace function transactions_sync_tax_reserve() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  -- 呼叫堆疊裡有 finance_sync_tax_reserve：是它自己在寫預留列，不遞迴（S1）
  c_syncing  constant text := '(^|[^A-Za-z0-9_])finance_sync_tax_reserve\(uuid\)';
  -- 呼叫堆疊裡有這些 finance_* 函式：它們最後會依 show_id 排序自己重算，這裡延後（M1）
  c_deferred constant text := '(^|[^A-Za-z0-9_])(finance_oen_approve\(jsonb,text\)|finance_import_transactions\(jsonb\)|finance_save_transaction\(uuid,uuid,jsonb\)|finance_delete_transaction\(uuid,text\)|finance_set_show_participants\(uuid,text\[\],boolean\))';
  v_ctx   text;
  v_shows uuid[];
  v_show  uuid;
begin
  get diagnostics v_ctx = pg_context;
  if v_ctx ~ c_syncing or v_ctx ~ c_deferred then
    return null;
  end if;

  -- transition table 只在自己的事件存在（INSERT 沒有 old_rows），所以三種事件分開查；自動預留列也算（S1）
  if tg_op = 'INSERT' then
    select array_agg(distinct n.show_id) into v_shows from new_rows n;
  elsif tg_op = 'DELETE' then
    select array_agg(distinct o.show_id) into v_shows from old_rows o;
  else
    -- UPDATE：依 id 對應新舊兩版（full join：萬一 id 被改，兩邊都當成有改變）；舊、新專案都重算
    select array_agg(distinct s.show_id) into v_shows
      from old_rows o
      full join new_rows n on n.id = o.id
     cross join lateral (values (o.show_id), (n.show_id)) as s(show_id)
     where s.show_id is not null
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
  '0021：transactions 寫入後（statement-level），對受影響的專案各呼叫一次 finance_sync_tax_reserve；'
  '在 finance_sync_tax_reserve 本身或會自己排序重算的 finance_* 函式裡觸發時不做事';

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
