## Why

平台要從「幾個功能頁」變成處理劇團所有事務的 dashboard。現在功能散在 9 個以上的入口，手機上看不到開發、工具箱、商演、YouTube 排程；畫面也不好認。Jesse 在 2026-12-26 看過 demo 後認可方向，要求規劃搬進正式平台。

## What Changes

- 全站換成對話泡泡視覺：Solar Shock 五色加黑白、平塗色塊、表情角色，不用陰影與框線。取代 2026-11-12 的 Soft UI。
- 入口收成六個：首頁、演出、錢、行程、筆記、工具。商演併入「演出」，YouTube 上片併入「行程」，開發併入「工具」。所有網址不變。
- 手機底部中間新增「記一筆」：先寫內容，再選筆記、待辦、收支或行程。電腦在左側選單最上方，並可按 N 開啟。
- 首頁只放跟登入的人自己有關的事：我的錢、輪到你、下一場、你的這七天、你最近的筆記。大家手上移到「待辦」的全部，Oen 待核准的數字放在導覽的「錢」。
- 「錢」是大家最常看的：手機底部是首頁、行程、記一筆、錢、筆記；演出放首頁右上角。
- AI agent 用既有的「連結 Claude」金鑰，可以一次查輪到誰、下一場、這七天、下一支片，也能記待辦與行程；碰不到財務。
- YouTube「上片規劃」清楚列出哪一天上哪支片、哪一週缺片，月曆與演出頁讀同一份資料。
- 新的 favicon 與手機主畫面圖示：橘色泡泡笑臉。
- 演出頁集中一場演出的筆記、待辦、錢、影片，並新增開演時間、場地、籌備階段三個欄位。
- 財務計算、權限、LINE Bot 指令與既有資料都不變。

## Capabilities

### New Capabilities

- `quick-capture`: 「記一筆」入口、類型猜測、送到四種既有寫入流程
- `home-dashboard`: 首頁內容與「輪到你」清單
- `workspace-grouping`: 六個入口的分組，以及商演、上片、開發的所在位置

### Modified Capabilities

- `brand-design-system`: 顏色、字體、圓角、圖表色與表面樣式全面更換，新增表情角色與泡泡規則
- `mobile-first-ui`: 導覽、頁首與電腦版並排規則
- `show-planning-page`: 單場演出頁與演出列表的版面
- `show-management`: 演出新增開演時間、場地、籌備階段
- `dev-tickets`: 輪到你的開發票併入首頁的單一清單
- `todo-board`: 日期標示與急迫程度的顏色
- `finance-overview`: 「錢」頁的區塊順序

## Impact

- Affected specs: `quick-capture`、`home-dashboard`、`workspace-grouping`、`brand-design-system`、`mobile-first-ui`、`show-planning-page`、`show-management`、`dev-tickets`、`todo-board`、`finance-overview`
- Affected code:
  - New: platform/components/face.tsx, platform/components/bubble.tsx, platform/components/quick-capture.tsx, platform/components/segment.tsx, platform/lib/capture.ts, platform/lib/home.ts, platform/lib/show-stage.ts, platform/lib/style-tokens.test.ts, platform/app/icon.svg, platform/app/apple-icon.png, platform/scripts/check-bubbles.mjs, platform/supabase/migrations/0024_show_details.sql
  - Modified: platform/app/globals.css, platform/app/layout.tsx, platform/app/(app)/layout.tsx, platform/components/bottom-nav.tsx, platform/components/top-bar.tsx, platform/components/icons.tsx, platform/components/avatar.tsx, platform/components/charts.tsx, platform/components/show-editor.tsx, platform/components/todo-board.tsx, platform/components/notes-board.tsx, platform/components/oen-inbox.tsx, platform/components/account-reconciliation.tsx, platform/components/tools-board.tsx, platform/components/ticket-board.tsx, platform/app/(app)/home/page.tsx, platform/app/(app)/shows/page.tsx, platform/app/(app)/shows/[id]/page.tsx, platform/app/(app)/shows/actions.ts, platform/app/(app)/calendar/page.tsx, platform/app/(app)/ideas/page.tsx, platform/app/(app)/finance/page.tsx, platform/app/(app)/tools/page.tsx, platform/app/(app)/tickets/page.tsx, platform/app/(app)/deals/page.tsx, platform/app/(app)/youtube-schedule/page.tsx, platform/app/login/page.tsx, platform/lib/shows.ts, platform/lib/youtube-schedule.ts, platform/app/favicon.ico
  - Removed: 無
- 資料庫：shows 新增三個可留空欄位，不改既有資料
- 會牽動 MCP：`/api/claude/*` 新增總覽、待辦、行程端點；既有端點的參數與回傳不變，`API_VERSION` 不變，外掛之後再包
