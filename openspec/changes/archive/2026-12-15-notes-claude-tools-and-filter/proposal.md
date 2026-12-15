<!--
最後更新：2026-12-14 16:55（台北時間）
誰幫忙的：看笑小柏 worker（Claude Opus 5.5）
修改摘要：整份同步到第八輪＋審查補修＋自訂分類：0021 migration（idea_categories 分類表、ideas.category、updated_at＋trigger）、/api/notes/autosave 行為、create_note 支援看笑營運與自訂分類、Impact 改成實際檔案。
-->
## Why

票 J-22（柏文）：看我笑話外掛只能操作「開發」頁的票，AI Agent 讀不到也寫不進平台的筆記；筆記頁也沒辦法只看某一類或某一場的筆記。之後八輪預覽回饋（UX 評估）把筆記頁改成 Keep 式卡片、三分類篩選、自動儲存；審查後補上帳號綁定與伺服器防呆；柏文最後拍板讓成員可以自己新增分類。

## What Changes

- **Claude 筆記 API**（金鑰驗證沿用 `/api/claude/*`，另外要有筆記頁 `ideas` 權限）：
  - `GET /api/claude/notes`：列出筆記（預設未封存、依最近更新排序），可帶 `category`（演出筆記／看笑營運／自訂分類／未分類筆記，舊值看我笑話等演出類別與「未分演出」照樣可用）、`show`（演出 id 或名稱）、`archived=1`；另回所有分類（含自訂，附筆數）與有筆記的場次。
  - `GET /api/claude/notes/<id>`：讀單則。
  - `POST /api/claude/notes`：新增，可帶 `show` 或 `category`（看笑營運或自訂分類），兩者擇一。
  - `API_VERSION` 1 → 2（尚未上線，這輪改動不再加一）。
- **筆記分類**：有掛演出＝演出筆記；沒掛演出時可以是「看笑營運」或成員自訂的分類；其餘＝未分類筆記。所有有筆記頁權限的成員都能在筆記表單「＋ 新增分類」，暫不提供改名／刪除。
- **資料庫 migration `0021_ideas_category_updated.sql`**：新表 `idea_categories`（預塞看笑營運；名稱唯一、1～20 字、不能和系統保留名撞名；RLS、稽核、不給 DELETE）；`ideas.category`（外鍵指到分類名稱）；`ideas.updated_at`（既有資料回填成 `created_at`，trigger 每次 update 寫 `now()`，trigger 函式收回 public 執行權限）。
- **筆記頁**：Keep 式卡片／列表、分類篩選清單（全部筆記、演出筆記可展開各場、看笑營運、自訂分類、未分類筆記、已封存）、排序（最近更新預設、最近演出分三區）、搜尋、詳情視窗；新增／編輯改成自動儲存（`/api/notes/autosave`，草稿、離線重試、衝突提示）。
- **自動儲存 API `/api/notes/autosave`**：只收同站、`application/json`、登入 cookie；請求帶 `userId`，和目前登入的帳號不同回 401（另一個分頁換了帳號時不會用新帳號身分寫入）；財務夥伴與停用帳號 403；演出不存在（或是帳本）、分類不存在、演出和分類同時帶回 400；已封存或不存在回 404；別處改過回 409；500 只回固定訊息。
- **外掛 `jokesonme-plugins`**：工具 `list_notes`、`get_note`、`create_note`；`list_notes` 的 `category` 不寫死選項（可篩自訂分類）；`create_note` 新增可選 `category`。

## Non-Goals

- 不透過 Claude API 編輯、改場次、封存或刪除筆記；Claude 也不能新增分類（分類只在網頁新增）。
- 自訂分類暫不做改名、刪除、排序。
- 不改 LINE 群組的 `/筆記` 指令（存進來仍是未分類筆記）與演出頁的筆記清單。
- 不同時套用多個分類或多場演出的篩選。

## Capabilities

### New Capabilities

(none)

### Modified Capabilities

- `claude-ticket-tools`: 金鑰可存取範圍擴大到筆記；新增筆記 API（含自訂分類）；外掛新增筆記工具。
- `idea-library`: 筆記頁改版（分類含自訂分類、篩選、排序、搜尋、詳情、自動儲存）與自動儲存 API。

## Impact

- 資料庫：新增 `platform/supabase/migrations/0021_ideas_category_updated.sql`，測試 `platform/supabase/test/ideas_category_updated.test.sql`。合併後要請 Jesse 對正式庫跑 `npm run db:migrate`。
- 新增檔案：platform/lib/note-filter.ts（＋test）、platform/lib/note-autosave.ts（＋test）、platform/lib/note-autosave-api.ts（＋test）、platform/lib/ideas.test.ts、platform/lib/claude/notes.ts（＋test）、platform/app/api/claude/notes/route.ts、platform/app/api/claude/notes/[id]/route.ts、platform/app/api/notes/autosave/route.ts、platform/components/notes-board.tsx
- 修改檔案：platform/lib/ideas.ts、platform/lib/claude/auth.ts（＋test）、platform/lib/claude/http.ts、platform/lib/claude/tokens.ts（＋test）、platform/app/(app)/ideas/page.tsx、platform/app/(app)/ideas/actions.ts、platform/app/globals.css、platform/components/icons.tsx、platform/components/idea-list.tsx、platform/components/claude-link.tsx、platform/scripts/seed-dev.mts、COLLABORATION.md
- 外掛 repo jokesonme-plugins：plugins/jokesonme/mcp/jokesonme.mjs、jokesonme.test.mjs、plugin.json（1.2.0）、marketplace.json、README.md
- 相依套件：無新增。
