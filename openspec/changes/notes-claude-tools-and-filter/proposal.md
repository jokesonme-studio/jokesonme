## Why

票 J-22（柏文）：看我笑話外掛現在只能操作「開發」頁的票，AI Agent 讀不到也寫不進平台的筆記；筆記頁也只有卡片上的演出標籤可以「指派到哪一場」，沒有辦法只看某一類或某一場的筆記。

## What Changes

- 平台 Claude API 新增筆記端點（金鑰驗證沿用 `/api/claude/*` 既有方式）：
  - `GET /api/claude/notes`：列出筆記，可帶 `category`（演出類別或「未分演出」）、`show`（演出 id 或名稱）、`archived=1`；每則附分類與對應場次，另附可用的分類與場次清單。
  - `GET /api/claude/notes/<id>`：讀單則完整內容。
  - `POST /api/claude/notes`：新增一則筆記（可指定場次），作者記金鑰主人，新增後出現在平台筆記頁。
- 筆記的「分類」＝筆記所屬演出的演出類別（`shows.series`：看我笑話／現代問題維修中心／專場，未設定時用既有的 `guessSeries` 推測）；沒有掛演出的筆記分類是「未分演出」。不新增資料欄位、不加 migration。
- 呼叫筆記端點除了要有效金鑰，還要金鑰主人有筆記頁權限（`lib/auth/access.ts` 的 `ideas` 區域）；金鑰仍只在 `/api/claude/*` 有效，碰不到財務等其他區域。
- `platform/lib/claude/tokens.ts` 的 `API_VERSION` 由 1 改為 2。
- 外掛 `jokesonme-plugins` 同步新增工具 `list_notes`、`get_note`、`create_note`（`create_note` 先列給使用者確認才呼叫），外掛 `API_VERSION` 改為 2、版本號 1.2.0；平台太舊（找不到筆記端點）時回白話說明。
- 筆記頁「全部」與「已封存」檢視新增「篩選」按鈕：展開後可選一個分類或一場演出，畫面只留符合的筆記卡片；按「清除篩選」回到全部。篩選條件放在網址（`?cat=`／`?show=`），篩選邏輯是 `lib/` 的純函式並有單元測試。

## Non-Goals

- 不透過 API 編輯、改場次、封存或刪除筆記（只有列出、讀單則、新增）。
- 不新增筆記自己的分類欄位或標籤；分類完全由所屬演出決定。
- 不改 LINE 群組的 `/筆記` 指令與演出頁的筆記清單。
- 不同時套用多個分類或多場演出的篩選（一次一個條件）。

## Capabilities

### New Capabilities

(none)

### Modified Capabilities

- `claude-ticket-tools`: 金鑰可存取的範圍從「開發票」擴大到「開發票＋筆記」；新增筆記 API；外掛工具新增 `list_notes`、`get_note`、`create_note`。
- `idea-library`: 筆記頁新增依分類或場次篩選。

## Impact

- 新增檔案：platform/lib/note-filter.ts、platform/lib/note-filter.test.ts、platform/lib/claude/notes.ts、platform/lib/claude/notes.test.ts、platform/app/api/claude/notes/route.ts、platform/app/api/claude/notes/[id]/route.ts、platform/components/note-filter.tsx
- 修改檔案：platform/lib/ideas.ts、platform/lib/claude/auth.ts、platform/lib/claude/auth.test.ts、platform/lib/claude/http.ts、platform/lib/claude/tokens.ts、platform/lib/claude/tokens.test.ts（API 版本斷言）、platform/app/(app)/ideas/page.tsx、platform/components/idea-list.tsx、platform/components/claude-link.tsx（說明文字）、COLLABORATION.md（金鑰範圍說明）
- 外掛 repo jokesonme-plugins：plugins/jokesonme/mcp/jokesonme.mjs、plugins/jokesonme/mcp/jokesonme.test.mjs、plugins/jokesonme/.claude-plugin/plugin.json、.claude-plugin/marketplace.json、README.md
- 資料庫：無 migration。
- 相依套件：無新增。
