## 1. 純函式

- [x] 1.1 照 design「Pure note filter module」與「Note category derives from the show series」（分類取自演出的 `shows.series`，沒掛演出為「未分演出」，不加 migration）新增 `platform/lib/note-filter.ts`（`NOTE_CATEGORIES`、`noteCategory`、`parseNoteFilter`、`matchesNoteFilter`、`filterNotes`、`matchingShowIds`、`noteFilterOptions`、`resolveShow`、`validateNoteText`、`noteExcerpt`），不 import 資料庫。驗證：`platform/lib/note-filter.test.ts` 覆蓋 claude-ticket-tools「Note API」的篩選表與新增表文字規則、idea-library「Filter notes by category or show」的篩選表、`show` 優先於 `cat`、未知分類視為沒篩選、場次選項排序與筆數、依 id 或名稱找演出；`npm run test` 通過。

## 2. 平台 API

- [x] 2.1 （滿足 claude-ticket-tools「Key scope and authentication」：金鑰只碰得到開發頁與筆記）照 design「Notes require the ideas area」在 `platform/lib/claude/auth.ts` 新增 `checkClaudeArea`，讓 `withClaudeUser` 接受選填區域，不符回 403「你沒有筆記頁的權限」；照「API version 2 and plugin compatibility」把 `API_VERSION` 改為 2，並在 `platform/lib/claude/tokens.test.ts` 新增版本斷言。驗證：`platform/lib/claude/auth.test.ts` 斷言 admin、member 可用筆記，finance_partner 與已停用的人 403，撤銷的金鑰讀筆記 401；`npm run test`、`npm run typecheck` 通過。
- [x] 2.2 [after: 1.1, 2.1] 照 design「Notes API endpoints」在 `platform/lib/ideas.ts` 新增 `getIdea`、`insertIdea`，新增 `platform/lib/claude/notes.ts`（回傳格式）、`platform/app/api/claude/notes/route.ts`（GET 列出、POST 新增）與 `platform/app/api/claude/notes/[id]/route.ts`（GET 讀單則），都帶 `"ideas"` 區域、資料存取用 `db("user:<id>")`；滿足 claude-ticket-tools「Note API」。驗證：`platform/lib/claude/notes.test.ts` 斷言分類、場次、作者、網址；`npm run typecheck`、`npm run lint` 通過。

## 3. 筆記頁篩選

- [x] 3.1 [after: 1.1] （第一輪，已由 3.3 取代）新增 `platform/components/note-filter.tsx`（分頁下方「篩選」按鈕），修改 `platform/app/(app)/ideas/page.tsx` 讀 `cat`／`show`、用 `filterNotes` 篩、傳選項給篩選按鈕，修改 `platform/components/idea-list.tsx` 支援 `filterShowIds` 與 `composerShowId`；只用 `globals.css` 既有 class；滿足 idea-library「Filter notes by category or show」。驗證：`npm run typecheck`、`npm run lint` 通過；篩選邏輯由 1.1 的單元測試涵蓋。
- [x] 3.3 [after: 3.1] （第二輪，柏文預覽回饋）查手機點「篩選」沒反應的根因（結論寫進 design Risks 與交接摘要）；照 design「Show tab and dialog on the notes page」移除 `platform/components/note-filter.tsx`，分頁改成「全部｜演出場次｜未分演出｜已封存」，新增 `platform/components/note-show-modal.tsx`、`platform/components/dialog-escape.tsx`，`platform/lib/note-filter.ts` 新增 `groupShowOptions`、`noteFilterLabel`、`ideasHref`，`globals.css` 新增少量排版 class（不加顏色）；滿足 idea-library「Filter notes by category or show」。驗證：`platform/lib/note-filter.test.ts` 新增分組、名稱、網址來回測試；本機 Playwright 以 390px（手機觸控）與 1280px 操作：開視窗、點遮罩關、選一場只剩該場、Esc 關、「看全部筆記」清除，經預覽代理（client 程式沒啟動）時除 Esc 外都能用。
- [x] 3.2 更新 `platform/components/claude-link.tsx` 說明文字與 `COLLABORATION.md` 第七節，說明連結後也能讓 Claude 查與新增筆記、金鑰只碰得到開發頁與筆記。驗證：`npm run lint` 通過。
- [x] 3.4 [after: 3.3] （第三輪，柏文回饋：場次名稱塞在分頁裡會被吃掉）照 design「Show tab and dialog on the notes page」，「演出場次」分頁文字固定，選了條件後在分頁下方加 `.note-filter-bar` 橘色提示列，完整顯示場次名稱並附「換場次」「清除」；移除 `.seg-label`。驗證：`npm run typecheck`、`npm run lint` 通過；假資料預覽（next start）以 Playwright 在 390px 觸控與 1280px 各跑 16 項（分頁順序、開視窗、點背景關、選長名稱場次後提示列完整不截斷且在分頁正下方、無橫向捲動、換場次、Esc、清除、這類全部、已封存＋場次）全部通過，柏文用手機看過。

## 4. 外掛

- [x] 4.1 [after: 2.2] 照 design「Plugin note tools」與「API version 2 and plugin compatibility」修改 `jokesonme-plugins` 的 `plugins/jokesonme/mcp/jokesonme.mjs`（新增 `list_notes`、`get_note`、`create_note`，`API_VERSION` 改 2，404 非 JSON 錯誤回「平台還沒更新」），更新 `plugin.json` 版本 1.2.0 與說明、`marketplace.json` 說明、`README.md` 用法；滿足 claude-ticket-tools「Plugin tools」。驗證：`jokesonme.test.mjs` 新增：九個工具、`create_note` 描述要求先確認、沒連結不打平台、列表帶篩選參數與輸出格式、新增送出內容、平台 401 轉連結說明、403 轉達原因、平台 404 轉「還沒更新」；外掛測試通過。

## 5. 驗證

- [x] 5.1 [after: 2.2, 3.1, 3.2, 3.3, 4.1] 在 `platform/` 跑 `npm run test`、`npm run test:db`、`npm run typecheck`、`npm run lint`，輸出各寫進檔案再看，全部通過；外掛 repo 跑測試通過。第二輪改版後平台四項重跑通過（外掛未改）。第三輪改版後再重跑：213 項單元測試、typecheck、lint（0 錯誤）通過；`test:db` 在本機 Postgres 16 容器照 `scripts/test-db.sh` 步驟跑，20 支 migration 全記入 `_migrations`、12 支測試全 PASSED；外掛 16 項通過。
- [ ] 5.2 [after: 5.1] 本機瀏覽器驗收（需開發用 Supabase，交柏文）：以 `dev-member` 開 `/ideas`，1280px 與 390px 各操作一次「演出場次」→ 選一場、選「這類全部」、「看全部筆記」清除、點遮罩／關閉鈕／Esc 關閉；設 `JOKESONME_URL=http://localhost:3000` 連結外掛後列出、讀取、新增筆記並在筆記頁看到；撤銷後再列出得到連結說明。
