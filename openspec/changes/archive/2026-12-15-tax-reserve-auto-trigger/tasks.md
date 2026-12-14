## 1. 資料庫

- [x] 1.1 新增 platform/supabase/test/tax_reserve_trigger.test.sql：直接／批次 INSERT（同專案只重算一次）、UPDATE 金額／日期跨年／排除成員／分類／搬專案、軟刪除與還原、硬刪除、不遞迴、共同基金支出、刪除專案、service_role 與受 RLS 限制的角色寫入、finance_* 明確路徑結果與稽核不變、與獨立算式核對。驗證：沒有 trigger 時測試失敗。
- [x] 1.2 [after: 1.1] 新增 platform/supabase/migrations/0022_tax_reserve_auto_trigger.sql：三個 statement-level trigger 共用 transactions_sync_tax_reserve()，security definer、收回應用角色 execute、結尾寫入 _migrations，不動既有資料。驗證：`npm run test:db` 退出碼 0。

## 2. 說明與驗收

- [x] 2.1 lib/finance/calc.ts、reserve.ts 的註解補上 0022 trigger。
- [x] 2.2 在 platform 跑 `npm run test`、`npm run test:db`、`npm run typecheck`、`npm run lint`，四個退出碼都是 0；用 check-tax-reserves.mts 對本機測試庫核對 TypeScript 與資料庫一致。
- [x] 2.3 本機演練：在已有資料的庫上套用 0022 不改動任何資料列、可重複套用。

## 3. 第一次審查修正（REVIEW1）

- [x] 3.1 M1：finance_oen_approve、finance_import_transactions、finance_save_transaction、finance_delete_transaction、finance_set_show_participants 執行期間 trigger 延後（以 PG_CONTEXT 呼叫堆疊比對函式簽章），由函式最後依 show_id 排序重算。驗證：測試 10、12、13 與 test-db-concurrency.sh 通過。
- [x] 3.2 S1／N1：防遞迴改為「finance_sync_tax_reserve 在堆疊上」，自動預留列本身的寫入也重算並自我修復；拿掉 pg_trigger_depth() > 1。驗證：測試 6、14b。
- [x] 3.3 S2／N2／N3／N4：0022 檔頭與 proposal 寫明 replica 模式會繞過 trigger、手動重算要帶 actor、lock_timeout（set_config 交易內 5s）、正式庫套用步驟、錯誤訊息鍵值的理論風險。
- [x] 3.4 測試缺口：oen_approve 與「關掉 trigger」逐項比對、import 部分略過、0 列語句、ON CONFLICT DO UPDATE、一般列與自動預留列互轉、從別的 trigger 寫入、例外後延後失效。
- [x] 3.5 新增 scripts/test-db-concurrency.sh（由 test-db.sh 呼叫）：兩條連線確定性交錯，修正後不死鎖、延後清單拿掉時重現死鎖。驗證：連跑 6 次全部通過。
- [x] 3.6 新增 scripts/test-db-reverse.sh：拿掉 trigger、拿掉延後清單、拿掉 syncing 偵測、換回 6411b0e 舊版 0022，測試都必須失敗。驗證：退出碼 0。
- [x] 3.7 演練：有假資料的拋棄式庫以非 superuser 擁有者套 0001–0020 → 舊版 0022 → 新版 0022（psql -1）→ 再套兩次，transactions 與 audit_log 都不變；lock_timeout 在被長交易擋住時 5 秒後整支回滾。

## 4. 合併與正式庫套用

- [x] 4.1 [after: 3.7] PR #25 更新說明：寫明新 migration 0022、審查修正內容、合併後依下面的步驟套用。 （2026-12-15：PR 標題與說明改成 0022，合併前改號以避開筆記的 0021）
- [x] 4.2 （Jesse）套用前先把兩筆周邊成本從「周邊商品」改成支出（平台畫面 = finance_save_transaction；或直接 SQL，交易內先 `set local app.actor = 'migration'`（或明確的維運 actor），否則 audit_row 會丟 missing actor）。改完後立刻對正式庫跑完整的 `scripts/check-tax-reserves.mts`，列出**所有**需要調整的專案並留存清單（不只先前發現的 8 個；改分類造成的預留差異也會在清單上）。 （2026-12-15 確認：兩筆依靠創意周邊費用已於 2026-12-07 由看笑行政改為行政雜支；套用前 check-tax-reserves 30 個專案 0 個需調整）
- [x] 4.3 [after: 4.2]（Jesse）離峰跑 `npm run db:migrate` 套用 0022；若因 lock timeout 失敗（整支回滾）就稍後重跑。 （2026-12-15 已套用 0022，三個 trigger 建立）
- [x] 4.4 [after: 4.3]（Jesse）同一個維運窗口在交易內 `set local app.actor = 'migration'`（或明確的維運 actor），依 show_id 排序對 4.2 清單上的專案逐一 `select finance_sync_tax_reserve(id)` 後 commit。 （4.2 清單為空，不需重算）
- [x] 4.5 [after: 4.4]（Jesse）再跑一次 `scripts/check-tax-reserves.mts`，確認 0 個專案需要調整；若不是 0，對新列出的專案重跑 4.4 並調查原因，直到為 0。 （2026-12-15 套用後 check-tax-reserves：30 個專案 0 個需調整）
- [x] 4.6 已套過舊版 0022 的開發庫：手動 `psql -1 -f platform/supabase/migrations/0022_tax_reserve_auto_trigger.sql`（db:migrate 會略過已記錄的 0022）。 （不適用：沒有套過舊版的共用開發庫，本機測試庫每次重建）
