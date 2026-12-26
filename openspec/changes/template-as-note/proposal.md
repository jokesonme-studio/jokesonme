## Why

每建立一場月號，平台就自動產生一整批待辦，每場都要一件一件勾掉。Jesse 2026-12-26：這些項目變成每場演出的一則提醒筆記就好，不要變成待辦。

## What Changes

- 建立月號（或存檔一場還沒有提醒的未來月號）時，把範本整理成一則「演出提醒」筆記掛在那場演出；不再產生待辦。
- 筆記依「演出前／後幾天」分段，負責人寫在項目前面，不寫日期，所以改演出日不用跟著改。
- 每場最多一則：重存、改日期、改過內容、封存或搬走之後都不會再長出來。
- 提醒筆記只在那場演出頁看得到，不進筆記頁的清單、搜尋與筆數（每場內容幾乎一樣，會洗版）。
- 管理頁「月號模板」改名「演出提醒範本」。
- 一次性整理：還沒演的月號補上提醒筆記；已演完場次沒勾完的自動待辦收起來（可復原）。
- 順帶修正：維修中心（藍色）演出的編輯表單，文字繼承了泡泡的白色而看不見。

## Non-Goals

- 不改待辦頁、不刪除已勾完的舊自動待辦、不新增資料庫欄位。
- 不改 Claude 外掛端點的參數與格式（list_notes 指定場次時才會列出提醒筆記）。
- 專場與其他類型仍然沒有自動提醒。

## Capabilities

### New Capabilities

(none)

### Modified Capabilities

- `show-todo-templates`: 範本改成產生一則筆記，不再產生待辦

## Impact

- Affected specs: show-todo-templates
- Affected code:
  - New: platform/scripts/oneoff-template-notes-20261226.mts
  - Modified: platform/lib/templates.ts, platform/lib/templates.test.ts, platform/app/(app)/shows/actions.ts, platform/app/(app)/shows/[id]/page.tsx, platform/app/(app)/ideas/page.tsx, platform/app/(app)/shows/page.tsx, platform/app/api/claude/notes/route.ts, platform/lib/claude/notes.ts, platform/app/(app)/admin/template/page.tsx, platform/app/(app)/admin/template/actions.ts, platform/app/(app)/me/page.tsx, platform/components/show-editor.tsx, platform/app/globals.css, platform/scripts/oneoff-show-dates-20261003.mts
  - Removed: (none)
