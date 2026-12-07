## 1. 資料庫

- [x] 1.1 新增 platform/supabase/test/tax_reserve_trigger.test.sql：直接／批次 INSERT（同專案只重算一次）、UPDATE 金額／日期跨年／排除成員／分類／搬專案、軟刪除與還原、硬刪除、不遞迴、共同基金支出、刪除專案、service_role 與受 RLS 限制的角色寫入、finance_* 明確路徑結果與稽核不變、與獨立算式核對。驗證：沒有 trigger 時測試失敗。
- [x] 1.2 [after: 1.1] 新增 platform/supabase/migrations/0021_tax_reserve_auto_trigger.sql：三個 statement-level trigger 共用 transactions_sync_tax_reserve()，security definer、收回應用角色 execute、結尾寫入 _migrations，不動既有資料。驗證：`npm run test:db` 退出碼 0。

## 2. 說明與驗收

- [x] 2.1 lib/finance/calc.ts、reserve.ts 的註解補上 0021 trigger。
- [x] 2.2 在 platform 跑 `npm run test`、`npm run test:db`、`npm run typecheck`、`npm run lint`，四個退出碼都是 0；用 check-tax-reserves.mts 對本機測試庫核對 TypeScript 與資料庫一致。
- [x] 2.3 本機演練：在已有資料的庫上套用 0021 不改動任何資料列、可重複套用。
- [ ] 2.4 [after: 2.2] 開 PR，寫明新 migration 0021、合併後跑 `npm run db:migrate`，並手動重算 8 個專案後用 check-tax-reserves.mts 確認 0 個需要調整。
