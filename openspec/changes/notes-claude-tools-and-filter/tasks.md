<!--
最後更新：2026-12-15 01:10（台北時間）
誰幫忙的：T3 Code／Claude（Claude Opus 5.5）
修改摘要：新增 3.8（第十二輪：手機上一頁關掉筆記畫面、回到筆記頁）。前一版：新增 3.7（第十一輪：單一新增鈕、按＋先選分類、分類視窗置中）。前一版：新增 3.6（第十輪 Keep 式筆記畫面）。
-->
## 1. 純函式

- [x] 1.1 照 design「Pure note filter module」與「Note categories: built-in plus custom (idea_categories)」維護 `platform/lib/note-filter.ts`（分類、自訂分類名稱檢查、篩選、排序、網址、舊參數導向），不 import 資料庫。驗證：`platform/lib/note-filter.test.ts` 覆蓋 idea-library「Note categories」「Custom note categories」的名稱表、「Filter and sort notes」與 claude-ticket-tools「Note API」的篩選表；`npm run test` 通過。

## 2. 平台 API

- [x] 2.1 （滿足 claude-ticket-tools「Key scope and authentication」）照 design「Claude notes API」新增 `checkClaudeArea`、`withClaudeUser(..., "ideas")`，`API_VERSION` 改 2。驗證：`platform/lib/claude/auth.test.ts`、`tokens.test.ts`；`npm run test` 通過。
- [x] 2.2 [after: 1.1, 2.1] 照 design「Claude notes API」新增 `/api/claude/notes`（GET／POST）與 `/api/claude/notes/[id]`，`lib/claude/notes.ts` 整理回傳與 `parseCreateNoteTarget`（show／category 擇一、看笑營運與自訂分類）；滿足 claude-ticket-tools「Note API」。驗證：`platform/lib/claude/notes.test.ts` 斷言分類、場次、網址、create_note 的看笑營運／自訂分類／衝突輸入；`npm run typecheck` 通過。

## 3. 筆記頁

- [x] 3.1 （第一～三輪，已被取代）篩選按鈕 → 演出場次彈窗 → 三分類清單；`note-filter.tsx`、`note-show-modal.tsx`、`dialog-escape.tsx` 已刪除。
- [x] 3.2 更新 `platform/components/claude-link.tsx` 說明文字與 `COLLABORATION.md` 第七節。驗證：`npm run lint` 通過。
- [x] 3.3 （第四～七輪）照 design「Notes page」做 Keep 式卡片／列表、篩選清單（演出可展開、其他年份彈窗）、最近演出三區、詳情視窗、表單分類清單；滿足 idea-library「Filter and sort notes」「Idea library page」「Assign idea to a show」。驗證：`note-filter.test.ts`；柏文在預覽確認。
- [x] 3.4 [after: 3.3] （第八輪）照 design「Autosave」新增 `platform/lib/note-autosave.ts` 與 `/api/notes/autosave`，筆記表單改自動儲存；滿足 idea-library「Note autosave」。驗證：`platform/lib/note-autosave.test.ts`。
- [x] 3.5 [after: 3.4] （審查補修）照 design「Note autosave API」：請求帶 `userId`、不符回 401；財務夥伴 403；`showId` 必須是演出、23503／23514 轉 400；newId 撞 id 不再 force；已封存回 gone；Content-Type 嚴格比對、沒有 Sec-Fetch-Site 時比對 Origin；500 不透出資料庫錯誤。處理邏輯抽到 `platform/lib/note-autosave-api.ts`。滿足 idea-library「Note autosave API」。驗證：`platform/lib/note-autosave-api.test.ts`、`platform/lib/ideas.test.ts`、`note-autosave.test.ts`（401 停止重試、草稿保留）。
- [x] 3.6 [after: 4.2] （第十輪）照 idea-library「Keep-style note screen」把詳情視窗與筆記表單合併成 `NoteKeepSheet`：點開預設閱讀、點內文就地切成標題＋內文欄（游標落在點到的字）、底部純 icon 列（分類 icon＋chip 開 `NoteCategoryDrawer`、⋮）、頂部 ← 與封存 icon、`useVisualViewport` 寫 `--vv-top`／`--vv-height` 讓底部列貼在鍵盤上方；拿掉手機選場次二級頁。驗證：預覽站 Playwright 390／1280 實測（含模擬 visualViewport 縮成 420px）；`npm run lint`、`npm run build` 通過。
- [x] 3.7 [after: 3.6] （第十一輪）手機只留右下懸浮「＋」（工具列「＋」加 `desk-only`），桌機只留工具列「＋」；按「＋」或 N 先開置中的 `NewNoteCategoryPicker`（「新增筆記到哪個分類？」，選分類／場次／新增分類後才開筆記，取消不建筆記；有可還原的新增草稿照舊直接還原）；`NoteCategoryDrawer`（`.keep-cat`）手機桌機一律置中，打開前先讓輸入框失焦。滿足 idea-library「Keep-style note screen」「Idea library page」。驗證：預覽站 Playwright 390／1280 量測按鈕數與視窗 boundingBox；`npm run lint`、`npm run build` 通過。
- [x] 3.8 [after: 3.7] （第十二輪）照 idea-library「Keep-style note screen」：`notes-board.tsx` 新增 `useBackClose`，筆記畫面或選分類視窗打開時推一筆同網址的歷史紀錄（`jkNoteSheet`），瀏覽器／手機上一頁只關畫面（照 ← 立刻存）並留在原本的篩選；用 ←、Esc、遮罩、封存關掉時退掉那筆紀錄。驗證：預覽站 Playwright 390／1280 共 26 項（選分類視窗、新增中、編輯中、篩選中、分類視窗開著、已封存筆記按上一頁；開關多次不疊歷史；沒開筆記時上一頁照常離開）；`npm run typecheck`、`npm run lint`、`npm run build` 通過。

## 4. 資料庫與自訂分類

- [x] 4.1 照 design「Migration 0021」新增 `platform/supabase/migrations/0021_ideas_category_updated.sql`（`idea_categories`、`ideas.category` 外鍵、`updated_at`＋trigger、收回 public execute）；滿足 idea-library「Note categories」「Custom note categories」。驗證：`platform/supabase/test/ideas_category_updated.test.sql`，`npm run test:db` 通過。
- [x] 4.2 [after: 4.1, 3.5] 筆記表單「＋ 新增分類」（server action `addNoteCategory`）、篩選清單動態列出自訂分類、`?cat=` 支援自訂分類（不存在的導回全部）；滿足 idea-library「Custom note categories」「Filter and sort notes」。驗證：`ideas.test.ts`（`createNoteCategoryWith`）、`note-filter.test.ts`；預覽站實測。

## 5. 外掛與驗證

- [x] 4.3 [after: 2.2] `jokesonme-plugins`：`list_notes`、`get_note`、`create_note`；`category` 不寫死 enum，`create_note` 可帶 `category`；README 說明自訂分類、舊說法「還沒分演出」改「未分類筆記」；滿足 claude-ticket-tools「Plugin tools」。驗證：外掛 `npm test`。
- [x] 5.1 [after: 4.2, 4.3] 用 Node 22 在 `platform/` 跑 `npm run test`、`npm run test:db`、`npm run typecheck`、`npm run lint`、`npm run build`，外掛跑 `npm test`，輸出寫進檔案再看，全部通過（結果記在 PR 內文）。
- [ ] 5.2 [after: 5.1] 開發用 Supabase 驗收（交柏文／Jesse）：以 `dev-member` 在 1280px 與 390px 操作篩選、新增自訂分類、自動儲存；連結外掛後列出、讀取、新增（含看笑營運與自訂分類）筆記；撤銷後再列出得到連結說明。
