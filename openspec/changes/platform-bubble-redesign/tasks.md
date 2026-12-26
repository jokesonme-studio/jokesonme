## 1. 全站換裝（入口與流程不變）

- [x] 1.1 依「先建立本機假資料環境」，這台電腦可以用假資料登入三種角色；驗證：以 `dev-admin`、`dev-member`、`dev-finance` 登入成功，新增一筆待辦只出現在本機庫，`platform/.env.local` 內容沒有變。
- [x] 1.2 依「先換設計變數再換版面」，`platform/app/globals.css` 與元件只使用新色票、字體與字級，滿足 Brand colour tokens、Typography with loaded webfont、Four-step type scale；驗證：`platform/lib/style-tokens.test.ts` 在加入色票外顏色、引用已刪除變數、寫死字級三種情況各失敗一次並指出檔名，還原後 `npm test` 退出碼 0。 [after: 1.1]
- [x] 1.3 卡片、按鈕、輸入框、選單與清單列改成平塗，滿足 Corner radius and surface styling、Consistent padding and alignment、Styled select controls，並移除 Brand orange usage restriction、Soft surface styling；驗證：本機每一頁的卡片與按鈕 `box-shadow` 都是 none，鍵盤移動時看得到焦點框。 [after: 1.2]
- [x] 1.4 依「角色與表情用程式繪製」提供表情與八位成員角色，滿足 Character and face components；驗證：單元測試涵蓋八位成員、沒有成員名稱的帳號與四種狀態，開啟減少動態時角色靜止。 [after: 1.2]
- [x] 1.5 依「泡泡是一整塊」提供泡泡元件與檢查工具，滿足 Speech bubble usage；驗證：`platform/scripts/check-bubbles.mjs` 在 10 種寬度通過，把尾巴移進圓角後失敗。 [after: 1.3]
- [x] 1.6 瀏覽器分頁與手機主畫面顯示橘色泡泡笑臉，滿足 Browser and home-screen icon；驗證：本機每頁的圖示連結回 200，16px 在淺色與深色分頁上都看得出眼睛和嘴巴。 [after: 1.1]
- [x] 1.7 圖表、金額與待辦日期依「金額不只靠顏色分辨」改色，滿足 Semantic colour tokens for financial state、Chart colour palette、Absolute date display、Due date urgency colouring；驗證：日期單元測試涵蓋未到、三天內、逾期，並以唯讀方式比對換裝前後財務總覽、演出收支、分潤與射程帳戶的數字完全相同。 [after: 1.3]
- [x] 1.8 換裝這一組在本機完成並提交；驗證：`npm test`、`npm run lint`、`npm run build`、`npm run test:db` 退出碼都是 0，由沒看過製作過程的 agent 檢查 375px 與 1440px 每頁截圖。 [after: 1.4, 1.5, 1.6, 1.7]

## 2. 新入口、記一筆、首頁

- [x] 2.1 導覽改成六個入口，商演、上片規劃、開發改由頁首切換，滿足 Seven main sections、Icon navigation、Page header economy；驗證：單元測試涵蓋每個舊網址對應的入口與三種角色看到的項目，並在 390px 與 1280px 各開一次 `/tickets`、`/deals`、`/youtube-schedule`、`/todos`。 [after: 1.8]
- [x] 2.2 每一頁都能開啟「記一筆」並預選類型，滿足 Quick capture entry point、Capture kind suggestion；驗證：`platform/lib/capture.test.ts` 涵蓋 spec 範例表、手動選擇不被覆蓋、金額零個、一個與多個，並確認在輸入框內按 N 不會開啟、筆記頁按 N 仍開新筆記。 [after: 2.1]
- [x] 2.3 依「記一筆重用既有寫入流程」存成筆記、待辦、行程，或開啟預填的收支表單，滿足 Capture saves through existing flows、Capture never loses text；驗證：在本機假資料環境各送一次並確認操作紀錄是本人，中斷伺服器時文字仍在，連按兩次只產生一筆。 [after: 2.2]
- [x] 2.4 首頁的「輪到你」把開發票與待辦合成一張清單，滿足 My turn list；驗證：`platform/lib/home.test.ts` 涵蓋排序、6 筆上限、總數、某一來源讀取失敗與沒有項目，點開發票只開那張票。 [after: 2.1]
- [x] 2.5 首頁只顯示跟自己有關的下一場、七天與筆記，大家手上移到待辦的全部，滿足 Home shows only what concerns the member、Home shows the next show、My week and my notes、Team workload、Desktop two-column pages；驗證：`platform/lib/home.test.ts` 確認上片與別人的截止日不會出現。 [after: 2.4]
- [x] 2.6 新入口這一組在本機完成並提交，另備「舊入口在哪裡」對照文字；驗證：四個檢查退出碼 0，並以 `dev-finance` 確認只看得到「錢」和帳號。 [after: 2.3, 2.5]

## 3. 演出、行程與上片規劃

- [x] 3.1 依「籌備階段只存演出前的狀態」，演出可記錄開演時間、場地與階段，滿足 Show start time, venue and preparation stage；驗證：`0024_show_details.sql` 的資料庫測試確認舊資料不變、不合法階段被拒絕、操作紀錄有寫入，`platform/lib/show-stage.test.ts` 涵蓋 spec 範例表。 [after: 2.6]
- [x] 3.2 依「上片規劃只有一份資料」，上片規劃列出每週哪天上哪支片、缺片與補片建議，滿足 Upload plan shows which video goes out on which day；驗證：單元測試確認 14 週都在、3/17 是缺片，並以唯讀查詢確認每個 `showId` 都對應到正確演出。 [after: 2.6]
- [x] 3.3 月曆同時顯示演出、內部行程與上片，滿足 Uploads appear on the calendar；驗證：單元測試確認 2027-01-27 有上片、2027-03-17 沒有，長片名不被切半，上片沒有編輯按鈕。 [after: 3.2]
- [x] 3.4 演出列表換成新版面，滿足 Shows page emphasises only the next show；驗證：本機確認前兩場是色塊、其他是白卡，已演出預設收合且數量正確。 [after: 3.1]
- [x] 3.5 單場演出頁集中筆記、待辦、錢與影片，滿足 Monthly planning page、Show page lists matching uploads；驗證：12 月號列出三支片，維修中心 2027 年 10 月號不會列出《看我觸發》，收入與支出和該場財務頁相同。 [after: 3.2, 3.4]
- [x] 3.6 演出與行程這一組在本機完成並提交；驗證：四個檢查退出碼 0，在含舊資料的本機庫套用 0024 後，既有演出筆數與名稱沒有變。 [after: 3.3, 3.5]

## 4. 錢、筆記、工具與收尾

- [x] 4.1 「錢」依新順序呈現，射程範圍帳戶在最下面，滿足 Money page order；驗證：同一份資料改版前後所有金額相同，沒有待確認時不出現提示，待確認仍需逐場核准。 [after: 3.6]
- [x] 4.2 筆記清單換成泡泡，編輯視窗只換外觀，自動儲存、草稿、返回鍵行為不變；驗證：既有筆記與自動儲存測試全部通過，375px 實際開啟、編輯、按返回回到原篩選。 [after: 3.6]
- [x] 4.3 工具箱、開發票、商演、個人頁與管理頁換成新版面，既有按鈕與權限不變；驗證：本機以三種角色各開一次，工具拖曳排序與開發票認領、交付仍可用。 [after: 3.6]
- [x] 4.4 登入、待核准與 LIFF 登入畫面換成新版面；驗證：未登入、待核准、登入失敗三種狀態在 375px 與 1440px 都看得到下一步。 [after: 3.6]
- [x] 4.5 依「網頁與 agent 走同一套檢查」新增 agent 查詢與記錄端點，滿足 Key scope and authentication、Agent overview、Agent todo and event operations；驗證：`platform/lib/claude/ops.test.ts` 通過，在本機以測試金鑰各打一次，操作紀錄是金鑰主人，回應不含金額與待核准筆數。 [after: 4.1]
- [x] 4.6 首頁與「錢」最上面顯示登入者自己的錢，手機底部有「錢」，滿足 My money、Home shows my own money for the year、Quick add from finance overview、Idea library page、Keep-style note screen；驗證：`platform/lib/finance/calc.test.ts` 確認和成員分潤同一列相同，不是八位成員時不出現。 [after: 4.1]
- [x] 4.7 依「一次交付而不是分四批上線」收尾：移除沒有使用的舊樣式與元件，以新規格取代 Visual direction selection，開一個 PR；驗證：四個檢查重跑，泡泡檢查在 10 種寬度通過，由沒看過製作過程的 agent 檢查 375px 與 1440px 截圖。 [after: 4.1, 4.2, 4.3, 4.4, 4.5, 4.6]
- [ ] 4.8 Jesse 明說後合併，先套用 0024 再部署；驗證：正式庫既有演出筆數與名稱沒有變，部署後在已登入的 Chrome 開首頁、演出、筆記、錢，確認新樣式、財務數字沒有變、主控台沒有錯誤。 [after: 4.7]
