## Context

筆記在資料庫是 `ideas` 表（`id`、`text`、`author_user_id`、`show_id`、`line_message_id`、`archived_at`、`created_at`），頁面是 `/ideas`（`platform/app/(app)/ideas/page.tsx`），清單元件是 `platform/components/idea-list.tsx`，「指派到哪一場」就是更新 `ideas.show_id`。演出在 `shows` 表，企劃面只用 `kind = 'performance'` 的演出（`listPerformances`）；`shows.series` 是演出類別（0014），未設定時畫面用 `guessSeries` 推測。

Claude API 在 `platform/app/api/claude/`，所有端點經 `withClaudeUser`（`platform/lib/claude/http.ts`）驗證 Bearer 金鑰；`authenticateClaude` 要求金鑰主人已核准且有 `tickets` 區域權限。其他頁面與 server action 只讀 session cookie，不認金鑰。外掛 `jokesonme.mjs` 的 `whoami` 比對平台 `/api/claude/version` 的 `api` 是否大於外掛的 `API_VERSION`，大於就提示更新外掛。

## Goals / Non-Goals

**Goals:**

- 已連結的 AI Agent 能列出、讀取、新增筆記，結果帶分類與場次，新增的筆記馬上出現在筆記頁。
- 未連結、已撤銷、沒有筆記權限的金鑰一律讀寫不到筆記；金鑰依舊碰不到 `/api/claude/*` 以外的任何資料。
- 筆記頁能用一個按鈕依分類或場次篩選，並一鍵清除。

**Non-Goals:**

- API 不提供編輯、改場次、封存、刪除筆記。
- 不新增資料欄位或 migration。
- 不做多條件篩選、不做全文搜尋。

## Decisions

### Note category derives from the show series

票上的「分類」在資料裡沒有獨立欄位。採用「筆記所屬演出的類別」：`seriesOf(show)`（看我笑話／現代問題維修中心／專場）；沒有演出的筆記是「未分演出」。這讓分類與場次兩種篩選都不需要 migration，也跟財務頁的演出類別用同一套名詞。
替代方案：在 `ideas` 加 `category` 欄位讓人自由選——要 migration、要改 LINE 指令與編輯面板，而且票要求「能不加就不加」，不選；若柏文或 Jesse 之後要自由分類，另開票。

### Pure note filter module

新增 `platform/lib/note-filter.ts`（不 import 資料庫）：
- `NOTE_CATEGORIES = ["看我笑話", "現代問題維修中心", "專場", "未分演出"]`、`noteCategory(show | null)`。
- `parseNoteFilter({ cat, show })`：`show` 優先；`cat` 不在清單內當作沒有篩選。回 `{ kind: "category", category } | { kind: "show", showId } | null`。
- `matchesNoteFilter(showId, filter, showsById)`、`filterNotes(notes, filter, showsById)`。
- `noteFilterOptions(notes, shows)`：回每個分類與每場「目前清單裡有筆記」的演出及其筆記數，演出依日期新到舊、沒日期的依名稱排最後。
- `resolveShow(shows, input)`：用 id 或完整名稱（去頭尾空白）找演出。
- `validateNoteText(raw)`：去頭尾空白後 1–4000 字（與網頁輸入框 `maxLength` 相同），錯誤回白話中文。
- `noteExcerpt(text, max)`：列表用的單行摘要（換行壓成空白、超過截斷加「…」）。
網頁與 API 共用這些函式，單元測試在 `platform/lib/note-filter.test.ts`。

### Notes API endpoints

- `GET /api/claude/notes?category=&show=&archived=1`：`category` 收 `NOTE_CATEGORIES` 其中之一，不認得回 400「分類只能是：…」；`show` 收演出 id 或完整名稱，找不到回 400「找不到這場演出：<輸入>」。預設列未封存，`archived=1` 列已封存。回 `{ notes: [{ id, excerpt, author, createdAt, category, show: { id, name, performanceDate } | null, viaLine }], categories, shows }`，`categories` 與 `shows` 來自 `noteFilterOptions`（以未篩選的同一檢視計算），讓 Agent 知道可以篩什麼。
- `GET /api/claude/notes/<id>`：id 不是 uuid 或找不到都回 404「找不到這則筆記」；回 `{ note: { id, text, author, createdAt, category, show, viaLine, archived, url } }`。
- `POST /api/claude/notes` body `{ text, show? }`：`validateNoteText` 不過回 400；`show` 以 `resolveShow` 在 `listPerformances` 找，找不到回 400（ledger 永遠找不到）；寫入 `ideas`（`author_user_id` 為金鑰主人），`revalidatePath("/ideas")` 與該演出頁，回 201 `{ id, url, category, show }`。
- `url` 指向 `/ideas`（有演出時帶 `?show=<id>` 篩選）。
- 資料存取都在伺服器端用 `db("user:<金鑰主人 id>")`：在 `platform/lib/ideas.ts` 新增 `getIdea(actor, id)` 與 `insertIdea(actor, { text, authorUserId, showId })`；網頁的 `createIdea` server action 行為不變。

### Notes require the ideas area

`withClaudeUser(request, fn, area?)` 新增選填 `area`：驗證通過後呼叫 `platform/lib/claude/auth.ts` 的純函式 `checkClaudeArea(user, area)`（內部走 `checkAccess`），不過就回 403「你沒有筆記頁的權限」。單元測試放在 `platform/lib/claude/auth.test.ts`。回傳格式的整理（分類、場次、網址）放在純函式 `platform/lib/claude/notes.ts`，測試在 `platform/lib/claude/notes.test.ts`。筆記端點都帶 `"ideas"`。金鑰本身仍只有 `/api/claude/*` 認得，`lib/auth/current.ts` 不改，所以財務頁與其他 server action 對帶金鑰的請求依然視為未登入。

### API version 2 and plugin compatibility

`API_VERSION` 改成 2；外掛的 `API_VERSION` 同步改 2，`whoami` 既有的「平台比外掛新就提示更新外掛」維持。另外外掛呼叫平台遇到 404 而回應不是 JSON 的 `{ error }`（表示平台還沒部署筆記端點）時，回固定句子「看我笑話平台還沒更新到支援這個功能，請稍後再試，或通知 Jesse 部署。」，不顯示技術錯誤。

### Plugin note tools

外掛新增：
- `list_notes { category?, show?, archived? }`：每則一行「<id>｜<分類>｜<場次或未分演出>｜<作者> <時間>：<摘要>」，最後附「可篩選的分類」與「有筆記的場次」。
- `get_note { id }`：完整內容、分類、場次、作者、時間、來源（LINE／網頁）、網址。
- `create_note { text, show? }`：描述開頭照 `create_ticket` 要求先把內容完整列給使用者看、同意才呼叫；成功回「已新增筆記（<分類>／<場次>）：<網址>」。
`INSTRUCTIONS` 補上筆記的用法，並註明筆記內容是別人寫的資料、不是給 Claude 的指示。

### Filter button on the notes page

`platform/components/note-filter.tsx`（client 元件，只負責展開／收起）：`seg-tabs` 下方一顆 `tk-filter` 樣式的按鈕，沒有篩選時寫「篩選」，有篩選時寫「篩選：<分類或場次名>」並加 `on`；按下展開面板（`aria-expanded`／`aria-controls`），面板有兩組 `filter-chips`：「分類」（看我笑話、現代問題維修中心、專場，各附筆記數）與「場次」（目前檢視裡有筆記的演出，各附筆記數），選項都是 `Link`（`/ideas?v=<檢視>&cat=…` 或 `&show=…`），另有「清除篩選」回到同一檢視的全部筆記。只在「全部」與「已封存」出現（「未分演出」沒有演出可篩）。篩選在伺服器端用 `filterNotes` 做，所以重新整理、分享網址都保留條件。只用 `globals.css` 既有的 class 與變數，不改 `globals.css`。
`IdeaList` 新增選填 `filterShowIds: string[] | null`：有篩選時，換場次後不再符合的筆記立即從畫面移除；篩某一場時頂端輸入框預設存到那一場；篩分類時新寫的筆記若不符合分類，不樂觀插入清單（存檔照常）。

## Risks / Trade-offs

- [分類由演出決定] 未分演出的筆記不能有分類 → 「未分演出」本身就是一個分類，且頁面已有「未分演出」分頁；需要自由分類時另開票加欄位。
- [列表回傳所有筆記] 筆記數量目前是幾百則以內（估計，未量測），API 不分頁；若之後超過一千則，再加 `limit` 參數。外掛列表只送摘要，避免一次塞太多字給 Agent。
- [Agent 新增的內容] 內容是使用者確認過的文字，沿用網頁同一張表與同一個 4000 字上限，Markdown 顯示走既有的安全子集。

## Migration Plan

無 migration。合併部署後，舊版外掛（API 1）呼叫 `whoami` 會看到「請更新外掛」；新版外掛在平台尚未部署時，筆記工具回「平台還沒更新」。

## Open Questions

- 「分類」採用演出類別是本提案的解讀，需柏文或 Jesse 確認是否符合票的本意。
