## Why

射程範圍的銀行帳戶同時放看我笑話工作室和支薪好友（傑哥、柏文）的錢。平台有每一筆收支與出款，但沒有一個數字能拿來跟帳戶餘額比，也看不出餘額裡兩邊各佔多少。

Jesse 2026-12-25 拍板：帳戶裡的錢全部都記在平台上；傑哥、柏文在工作室還沒領的分潤算工作室的錢。

## What Changes

- 財務總覽最上方新增「射程範圍帳戶」：看我笑話工作室與支薪好友各有多少、各由什麼組成、合計應該等於多少。
- 可輸入銀行餘額立刻看差額（只比對，不儲存）。
- 收支可以標記「錢還沒進出帳戶」（收入還沒入帳、支出還沒付款），標記後不算進餘額；不影響損益、分潤與稅務預留。
- 傑哥、柏文新增結算時要選這筆是哪一邊的錢。
- 回填只動備註已寫明的列：備註開頭是「支薪好友」的出款、備註寫「尚未入帳」的收支。

## Non-Goals

- 不串接銀行、不儲存餘額歷史。
- 不改分潤、共同基金、稅務預留的任何計算。

## Capabilities

### New Capabilities

- `account-reconciliation`: 把射程範圍帳戶的應有餘額拆成看我笑話工作室與支薪好友，並與銀行餘額比對

### Modified Capabilities

(none)

## Impact

- Affected specs: account-reconciliation（新增）
- Affected code:
  - New: platform/supabase/migrations/0023_account_reconciliation.sql
  - New: platform/supabase/test/account_reconciliation.test.sql
  - New: platform/lib/finance/account.ts
  - New: platform/lib/finance/account.test.ts
  - New: platform/components/account-reconciliation.tsx
  - Modified: platform/lib/finance/calc.ts
  - Modified: platform/lib/finance/data.ts
  - Modified: platform/app/(app)/finance/actions.ts
  - Modified: platform/app/(app)/finance/page.tsx
  - Modified: platform/components/ledger-sheet.tsx
  - Modified: platform/app/globals.css
- 程式會讀新欄位，正式庫必須先套用 0023 再部署。
- 直接寫資料庫的外部程式（看笑行政）新增出款時預設算工作室；付支薪好友的錢要帶 pool = 'duo'。
- 不牽動 MCP。
