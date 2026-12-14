<!--
最後更新：2026-12-14 17:00（台北時間）
誰幫忙的：看笑小柏 worker（Claude Opus 5.5）
修改摘要：整份改寫成目前的設計：分類（內建＋自訂分類表）、0021 migration、筆記頁篩選／排序、自動儲存與 /api/notes/autosave 的狀態碼、審查補修（userId 綁定、showId 驗證、newId 撞 id、已封存）、Claude API 與外掛。第一～二輪的舊設計（分類取自演出類別、無 migration、演出場次彈窗）已被取代，只在 Risks 留一句歷史。
-->
## Context

筆記在資料庫是 `ideas` 表，頁面是 `/ideas`（`platform/app/(app)/ideas/page.tsx` → client 元件 `platform/components/notes-board.tsx`）。演出在 `shows`，企劃面只用 `kind = 'performance'`（`listPerformances`，排除 ledger）。Claude API 在 `platform/app/api/claude/`，都經 `withClaudeUser` 驗 Bearer 金鑰；其他頁面與 route 只認 session cookie（`SameSite=Lax`）。

## Goals / Non-Goals

**Goals:**

- 已連結的 AI Agent 能列出、讀取、新增筆記（可指定演出、看笑營運或自訂分類），新增的筆記馬上出現在筆記頁。
- 筆記頁能依分類或場次篩選、排序、搜尋；新增／編輯不用按儲存、不怕斷線或關分頁丟字。
- 成員可以自己新增分類，網頁、API、外掛都認得。
- 金鑰碰不到 `/api/claude/*` 以外的資料；自動儲存 API 只收同站、同帳號的請求。

**Non-Goals:**

- Claude API 不提供編輯、改場次、封存、刪除筆記，也不新增分類。
- 自訂分類不做改名、刪除、排序。

## Decisions

### Note categories: built-in plus custom (idea_categories)

分類規則（`lib/note-filter.ts` 的 `noteCategory`）：有 `show_id`＝「演出筆記」；沒有 `show_id` 且 `category` 有值＝那個分類（看笑營運或自訂分類）；其餘＝「未分類筆記」。顯示順序固定為：演出筆記、看笑營運、自訂分類（依建立順序）、未分類筆記（`orderedCategories`）。

自訂分類存在新表 `idea_categories(id uuid pk, name text unique, created_by, created_at)`，`ideas.category` 用外鍵指到 `idea_categories.name`（`on update cascade` 留給日後改名）。選這個而不是 `ideas.category` 自由文字：分類要在「沒有任何筆記」時也出現在清單（新增完馬上能選、能篩），名稱也只需要檢查一次。用 `id uuid` 當主鍵是因為稽核 trigger 以 `id` 記錄列；名稱另加唯一。

名稱規則（`validateCategoryName`，資料庫 check 再擋一次）：去頭尾空白後 1～20 字；不能有換行等控制字元；不能是保留名：演出筆記、未分類筆記、全部、全部筆記、已封存、未分演出、其他、其他筆記（舊網址參數），與演出類別看我笑話、現代問題維修中心、專場（舊 API 參數會被當成演出類別篩選）。同名已存在時 `createNoteCategory` 回 `created=false` 並直接沿用，不報錯。

### Migration 0021

`0021_ideas_category_updated.sql`：
- `idea_categories`：RLS 開啟、不加 policy，收回 public／anon／authenticated／service_role 全部權限後只給 service_role `select, insert`（不給 UPDATE／DELETE），`attach_audit`（包成「沒掛過才掛」，讓整支可重跑），預塞「看笑營運」（`created_by = 'system:seed'`）。
- `ideas.category text`：拿掉第一版的 `ideas_category_check`，改外鍵 `ideas_category_fkey`；部分索引 `ideas_category_idx`。
- `ideas.updated_at timestamptz not null default now()`：先加欄位、回填 `created_at`、再設 not null；`ideas_touch_updated_at()` trigger 每次 update 寫 `now()`，函式 `revoke execute ... from public`；索引 `ideas_updated_idx`。
- 寫入資料的語句包在 `do` 區塊裡先 `set_config('app.actor', 'migration', true)`：`db:migrate` 整支一個交易、`test:db` 一句一個交易，兩邊都有 actor。
- 測試 `supabase/test/ideas_category_updated.test.sql`：種子、名稱規則（空白、未 trim、21 字、每個保留名、重複）、`ideas.category` 只收 null 或分類表的名稱、`updated_at` 新增等於 `created_at` 且 update 後前進（硬塞舊時間也會被覆蓋）、模擬舊資料重套 0021 後回填為 `created_at`、權限與稽核。

### Pure note filter module

`platform/lib/note-filter.ts`（不碰資料庫，網頁與 Claude API 共用）：`noteCategory`、`validateCategoryName`、`orderedCategories`、`parseCategoryInput(raw, known?)`（給 `known` 時只認清單裡的自訂分類；網頁網址不給，頁面再把不存在的自訂分類導回全部筆記）、`parseNoteFilter`、`filterNotes`、`noteFilterOptions(notes, shows, custom)`（所有分類含 0 則，筆記上有但清單沒有的自訂分類也列出）、`noteCategoryError(custom)`、`sortNotes`、`groupNotesByNearestShow`、`ideasHref`、`normalizeIdeasParams`（舊參數 `v=`、`pick=`、舊 `cat` 值導向新網址）、`validateNoteText`（1～4,000 字）等。

### Notes page

- 網址：`cat=<分類>` 或 `show=<演出 id>`（show 優先）、`archived=1`、`sort=`（`updated_desc` 預設不寫、`nearest_show`、`created_desc`、`created_asc`）、`q=`。
- 篩選清單（手機底部抽屜、桌機 popover）：全部筆記、演出筆記（可展開各場：即將演出＋今年，其他年份開彈窗搜尋）、看笑營運、自訂分類、未分類筆記，最下面已封存；每列附筆數。
- 「最近演出」排序分三區：尚未演出 → 其他筆記（看笑營運、自訂分類、未分類筆記）→ 已演完。
- 卡片／詳情的分類 tag：有演出顯示「日期＋短名」，沒有演出顯示分類名稱（含自訂分類）。
- 筆記表單分類清單：演出筆記（選場次）、看笑營運、自訂分類、未分類筆記，最後一列「＋ 新增分類」：輸入名稱 → server action `addNoteCategory`（`requireAction("ideas")`）→ 成功或同名已存在就直接選取並觸發自動儲存；名稱不合規則在輸入列下方顯示中文原因。

### Autosave

`lib/note-autosave.ts` 的 `NoteSaver`（純邏輯，fetch／localStorage／計時器由呼叫端注入）：停頓約 0.9 秒存、關閉或切走立刻存（keepalive）、一次只送一個請求、localStorage 草稿（`jk_note_draft:<meId>:` 分人存）、離線／5xx 依序重試（上限 30 秒）、409 衝突停下讓使用者選覆蓋、其他錯誤（400／401／403／404）不重試並保留草稿。新增的 id 在瀏覽器先產生（`newId`），重送不會建出第二則。每個請求帶開表單時的登入者 `userId`。分類欄位是 `scope=show|category|other` 加 `category` 名稱（舊草稿 `scope=ops` 還原成看笑營運）。

### Note autosave API

`POST /api/notes/autosave`（處理邏輯在 `lib/note-autosave-api.ts` 的 `handleAutosave`，route 只注入登入者、寫入與 revalidate）：

| 情況 | 回應 |
| ---- | ---- |
| `Sec-Fetch-Site` 不是 same-origin／none；沒有這個標頭時 `Origin` 的 host 和請求 host 不同 | 403「不接受跨站請求」 |
| Content-Type 的 MIME 本體不是 `application/json` | 415 |
| 沒登入 | 401「登入已過期…」 |
| 財務夥伴、待核准、已停用 | 403「你沒有筆記頁的權限」 |
| body 的 `userId` 缺少或和目前登入帳號不同 | 401「登入的帳號換了，請重新整理…」 |
| 內容空白或超過 4,000 字、分類名稱格式不對、演出和分類同時帶 | 400 |
| `showId` 不是演出（不存在、帳本 ledger、格式不對）；分類不在分類表；資料庫 23503／23514 | 400（「找不到這場演出」等） |
| 筆記不存在；已封存 | 404（已封存另有說明） |
| `baseUpdatedAt` 不符（別處改過）；`newId` 撞到的筆記不是同一次建立的重送 | 409，附目前內容 |
| 其他例外 | 500「儲存失敗，稍後會自動重試」，原始錯誤只寫 `console.error` |

`autosaveIdeaWith(client, …)`（`lib/ideas.ts`）：
- 一般更新加 `.is("archived_at", null)`，帶 `baseUpdatedAt` 時另比對 `updated_at`；沒更新到時查那一則：不存在或已封存回 gone，否則回 conflict。
- 用 `newId` 建立撞到 23505：查那一則；已封存回 gone、作者不是自己回 conflict；是自己的就以 `baseUpdatedAt = created_at`（不 force）更新——只有建立後沒被改過（也就是同一次建立的重送）才會寫入，否則 conflict。不再用 force 覆蓋。

### Claude notes API

- `GET /api/claude/notes`：`category` 用 `parseCategoryInput(raw, 分類表)`，不認得回 400「分類只能是：<目前所有分類>」；回 `{ notes, categories, shows }`，`categories` 含自訂分類；清單依 `updated_at`（新到舊）排序。
- `POST /api/claude/notes` body `{ text, show?, category? }`：`parseCreateNoteTarget` 決定目標——只帶 show＝那場演出；只帶 category（看笑營運或自訂分類）＝那個分類、`show_id = null`；`category` 是未分類筆記或不帶＝未分類；show 和分類同時帶、`category=演出筆記`、不認得的分類回 400 中文說明。回 201 `{ id, url, category, show }`。
- 筆記端點都帶 `"ideas"` 區域（`checkClaudeArea`），不符 403「你沒有筆記頁的權限」。

### API version and plugin

`API_VERSION = 2`（平台與外掛一致）。這輪的 `category` 是新增的可選欄位，v2 尚未上線，所以不再加一。外掛 `list_notes` 的 `category` 是一般字串（附 `examples`，不用 `enum`），`create_note` 新增可選 `category`；平台回的分類跟要求的不同時（舊平台不認得 category）明講，不默默存錯地方。

## Risks / Trade-offs

- [自訂分類只能新增] 打錯字的分類會留在清單 → 這輪柏文拍板暫不做改名／刪除；外鍵已設 `on update cascade`，之後要改名只需加 UPDATE 權限與畫面。
- [保留名清單在兩處] TS 與 migration 的 check 各寫一份 → 兩邊都有測試（`note-filter.test.ts` 與 `ideas_category_updated.test.sql` 逐一檢查）。
- [列表不分頁] 筆記目前幾百則以內（估計），API 與頁面不分頁；超過一千則再加 `limit`。
- [歷史] 第一輪「分類取自演出類別、不加 migration」與第二輪「演出場次彈窗」都已被取代；第二輪查到的「預覽環境 HMR WebSocket 連不上導致沒 hydrate」只影響 `next dev` 預覽，正式建置不受影響。

## Migration Plan

合併後請 Jesse 對正式庫跑 `npm run db:migrate`（套用 `0021_ideas_category_updated`），再部署。舊版外掛（API 1）`whoami` 會提示更新；新版外掛在平台還沒部署時，筆記工具回「平台還沒更新」。

## Open Questions

（無）
