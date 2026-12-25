## 1. 資料庫

- [x] 1.1 新增 platform/supabase/migrations/0023_account_reconciliation.sql（settlements.pool、transactions.cash_pending 與回填），對應「Records whose money has not moved yet」「Settlement records which side it pays」。驗證：`npm run test:db` 退出碼 0，含 account_reconciliation.test.sql。

## 2. 計算與畫面

- [x] 2.1 platform/lib/finance/account.ts 實作「Account balance split by owner」「Balance composition」。驗證：account.test.ts 通過，兩邊未領合計等於成員卡未付合計。
- [x] 2.2 財務總覽加入「射程範圍帳戶」區塊，含「Compare with the bank balance」與標記未入帳。驗證：1280 與 375 寬度畫面正常、沒有水平捲動。
- [x] 2.3 新增結算表單：傑哥、柏文必選哪一邊的錢。驗證：選巧達不出現選項，選柏文出現且必填。

## 3. 上線

- [ ] 3.1 正式庫套用 0023，再部署。驗證：回填出款 1 筆、未入帳 1 筆；財務總覽打得開。
- [ ] 3.2 Jesse 用實際銀行餘額對一次帳。
