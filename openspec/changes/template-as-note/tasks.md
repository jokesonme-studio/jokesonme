## 1. 範本改成筆記

- [x] 1.1 「Show reminder note」「Monthly show template」「No templates for special shows」：月號存檔只建立一則提醒筆記、不產生待辦；重存、改日期、封存、搬走都不重複。驗證：`npm test` 的 templates 測試，加上在本機假資料庫對照舊版（一整批待辦）與新版（0 待辦、1 筆記）
- [x] 1.2 移除「Template-generated due dates」：平移截止日與產生待辦的程式拿掉，管理頁改名「演出提醒範本」並更新說明。驗證：本機打開管理頁，`npx tsc --noEmit` 通過
- [x] 1.3 藍色演出的編輯表單文字看得見。驗證：本機打開維修中心演出的編輯表單，標籤文字是深色
- [x] 1.4 提醒筆記只在演出頁出現，不進筆記頁、演出清單筆數與不指定場次的 Claude 清單。驗證：`npm test` 的 templates 測試，本機筆記頁看不到、演出頁看得到

## 2. 上線

- [ ] 2.1 合併、部署後，先 dry-run 再執行 `scripts/oneoff-template-notes-20261226.mts --apply --expect=…`。驗證：未來月號各有一則提醒筆記、過去場次沒有未完成的自動待辦、手動待辦數量不變（合併、部署、寫入正式庫要 Jesse 明說）
