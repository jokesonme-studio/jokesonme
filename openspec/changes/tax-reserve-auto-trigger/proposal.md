## Summary

在 `transactions` 加資料庫 trigger：任何寫入（新增、修改、軟刪除／還原、硬刪除）完成後，自動對受影響的專案重算 3% 稅務預留，不再只靠 finance_* 函式明確呼叫。

## Motivation

稅務預留只在 finance_save_transaction、finance_import_transactions、finance_delete_transaction、finance_set_show_participants、finance_oen_approve 裡明確呼叫 finance_sync_tax_reserve 才會重算。直接對 `transactions` 寫入（整批匯入、直接 SQL、補記退款、改分類）不會更新預留；2026-12-07 正式庫因此有 8 個專案的預留少算或多算。Jesse 要求不管從哪個管道寫入，都要自動重算。

## Proposed Solution

- 新 migration `0021_tax_reserve_auto_trigger.sql`：`transactions_sync_tax_reserve()` 加三個 `AFTER … FOR EACH STATEMENT` trigger（INSERT／UPDATE／DELETE，transition table 的 trigger 一個只能掛一個事件）。
- 從 transition table 找出受影響的專案（UPDATE 時舊、新專案都算），每個專案一個語句只重算一次；只改備註等不影響預留的欄位不重算。自動預留列本身的寫入（直接改金額／日期／排除成員／專案、軟刪除、硬刪除、新增假的自動預留、一般列與自動預留列互轉）也算影響，會自我修復。
- 不遞迴：finance_sync_tax_reserve 自己寫預留列時 trigger 不做事（以呼叫堆疊判斷，見下）。不再用 `pg_trigger_depth() > 1`，從別的 trigger 寫 transactions 也會重算。
- 延後：在 finance_oen_approve、finance_import_transactions、finance_save_transaction、finance_delete_transaction、finance_set_show_participants 裡觸發時 trigger 不做事，交給這些函式最後原本就有的「依 show_id 排序逐一重算」。稽核筆數、重算次數、取鎖順序都與 0021 之前相同（第一次審查 M1：否則 oen_approve 每列重算一次，留下永久的稽核雜訊，而且取鎖順序失序會死鎖）。
- 「在哪個函式裡」用 `GET DIAGNOSTICS … PG_CONTEXT` 的呼叫堆疊比對函式簽章：跟著函式呼叫走，函式結束或例外回滾後自然失效。沒有用 `alter function … set app.*`，因為 PostgreSQL 15 以後非 superuser 不能在函式 SET 子句設定自訂參數（本機實測 permission denied），而 Supabase 跑 migration 的角色不是 superuser；`create or replace` 也會清掉 SET 子句。
- 已不存在的專案略過，不擋合法刪除。
- `SECURITY DEFINER`＋固定 `search_path`，重算一定看得到整個專案；函式不開放任何應用角色直接執行。
- 不改 finance_sync_tax_reserve 與任何 finance_* 函式的定義、不改計算規則、不新增資料表、不動既有資料。

## 會繞過 trigger 的寫入與限制

- `session_replication_role = replica`（pg_dump／pg_restore 還原、部分匯入工具）與 `alter table … disable trigger` 不會觸發 trigger；這類匯入完要手動重算。
- 直接 SQL 的多語句交易會依語句順序取各專案的 advisory lock、持有到 commit，可能與同時進行的 finance_* 互等而被判定死鎖（整筆回滾，不寫壞資料）。維運腳本請一個語句寫完，或依專案 id 排序寫。
- 直接寫入本身違反「每專案每分組每年度一筆自動預留」的唯一索引時，語句照常失敗。
- 以函式擁有者身分寫預留列撞到唯一索引時，錯誤訊息會帶出鍵值；目前沒有受 RLS 限制的寫入角色，只是理論風險。

## 正式庫套用步驟（Jesse）

1. 套用前：先把兩筆周邊成本從「周邊商品」改成支出。用平台畫面（finance_save_transaction）改，或直接 SQL：
   ```sql
   begin;
   set local app.actor = 'migration';   -- 或明確的維運 actor；沒設的話 audit_row 會丟 missing actor
   update transactions set category = '<支出分類>' where id in (…兩筆周邊成本…);
   commit;
   ```
   改完後立刻對正式庫跑完整的 `scripts/check-tax-reserves.mts`，列出**所有**需要調整的專案（不只先前發現的 8 個），把清單留存。這時 trigger 還不存在，改分類造成的預留差異會出現在這份清單上。
2. 離峰套用 `npm run db:migrate`（psql -1，整支 0021 在同一個交易裡，drop 與 create trigger 之間沒有空窗）。0021 會自己設 `lock_timeout = 5s`，只在這支 migration 的交易內有效；拿不到鎖會整支回滾，稍後重跑即可。
3. 套用後同一個維運窗口，依 show_id 排序重算第 1 步清單上的專案：
   ```sql
   begin;
   set local app.actor = 'migration';   -- 或明確的維運 actor；沒設的話 audit_row 會丟 missing actor
   select finance_sync_tax_reserve(id) from shows where id in (…第 1 步清單上的專案…) order by id;
   commit;
   ```
   不在套用後立刻重算的話，那些專案會在之後某次無關的寫入時被自動校正，稽核會記在那位無關的操作者名下。
4. 再跑一次 `scripts/check-tax-reserves.mts`，確認 0 個專案需要調整。**若不是 0，對新列出的專案重跑第 3 步並調查原因**，直到為 0。

已套過舊版 0021 的開發庫：`db:migrate` 會因 `_migrations` 已有紀錄而略過，要手動 `psql -1 -f platform/supabase/migrations/0021_tax_reserve_auto_trigger.sql`（可重跑，不動資料）。

## Non-Goals

- 不在 migration 裡回填或重算既有資料：正式庫需要調整的專案由人在套用後依上面的步驟手動重算。
- 專案改名成／改離「共同基金支出」（改的是 `shows`）不在這次範圍。

## Impact

- Affected specs: tax-reserve-calculation
- Affected code:
  - New: platform/supabase/migrations/0021_tax_reserve_auto_trigger.sql
  - New: platform/supabase/test/tax_reserve_trigger.test.sql
  - New: platform/scripts/test-db-concurrency.sh（兩條連線的取鎖順序／死鎖測試，由 scripts/test-db.sh 呼叫）
  - New: platform/scripts/test-db-reverse.sh（反向驗證：拿掉修正時測試必須失敗）
  - Modified: platform/scripts/test-db.sh（最後呼叫併發測試）
  - Modified: platform/lib/finance/calc.ts（註解）
  - Modified: platform/lib/finance/reserve.ts（註解）
- 合併後 Jesse 依「正式庫套用步驟」套用 0021 並手動重算。
- 不牽動 MCP／plugin。
