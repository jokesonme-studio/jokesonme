## Summary

在 `transactions` 加資料庫 trigger：任何寫入（新增、修改、軟刪除／還原、硬刪除）完成後，自動對受影響的專案重算 3% 稅務預留，不再只靠 finance_* 函式明確呼叫。

## Motivation

稅務預留只在 finance_save_transaction、finance_import_transactions、finance_delete_transaction、finance_set_show_participants、finance_oen_approve 裡明確呼叫 finance_sync_tax_reserve 才會重算。直接對 `transactions` 寫入（整批匯入、直接 SQL、補記退款、改分類）不會更新預留；2026-12-07 正式庫因此有 8 個專案的預留少算或多算。Jesse 要求不管從哪個管道寫入，都要自動重算。

## Proposed Solution

- 新 migration `0021_tax_reserve_auto_trigger.sql`：`transactions_sync_tax_reserve()` 加三個 `AFTER … FOR EACH STATEMENT` trigger（INSERT／UPDATE／DELETE，transition table 的 trigger 一個只能掛一個事件）。
- 從 transition table 找出受影響的專案（UPDATE 時舊、新專案都算），每個專案一個語句只重算一次；只改備註等不影響預留的欄位不重算。
- 不遞迴：自動預留列本身的寫入不算影響，另外 `pg_trigger_depth() > 1` 直接結束。
- 已不存在的專案略過，不擋合法刪除。
- `SECURITY DEFINER`＋固定 `search_path`，重算一定看得到整個專案；函式不開放任何應用角色直接執行。
- finance_* 函式裡的明確呼叫保留（重算冪等）；不改計算規則、不新增資料表、不動既有資料。

## Non-Goals

- 不在 migration 裡回填或重算既有資料：正式庫的 8 個專案由人在套用後手動呼叫 finance_sync_tax_reserve。
- 專案改名成／改離「共同基金支出」（改的是 `shows`）不在這次範圍。

## Impact

- Affected specs: tax-reserve-calculation
- Affected code:
  - New: platform/supabase/migrations/0021_tax_reserve_auto_trigger.sql
  - New: platform/supabase/test/tax_reserve_trigger.test.sql
  - Modified: platform/lib/finance/calc.ts（註解）
  - Modified: platform/lib/finance/reserve.ts（註解）
- 合併後 Jesse 要對正式庫跑 `npm run db:migrate`（套用 0021），再手動重算那 8 個專案。
- 不牽動 MCP／plugin。
