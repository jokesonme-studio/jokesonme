<!--
最後更新：2026-12-17 08:35
誰幫忙的：OpenBot／Claude
修改摘要：輸贏附帶改存在本場設定，記錄需要的後端更新；預設懲罰換新
-->

# 看我笑話現場投票（前端）

- 投影控制頁：`/live-vote/index.html`；觀眾投票頁：`/live-vote/vote.html`（免登入）。
- 這個資料夾的檔案從 `allen365apple/jokes-on-me` 的 `live-vote/`（commit `cf13878`）原樣複製，`../love-improv/` 的 QR 產生器與頭像也一起複製到 `public/love-improv/`。
- 後端（`jlv_live_*` 資料表與函式）在柏文的 Supabase，由柏文維護，平台沒有對應的 migration。前後端的介面是 RPC `jlv_live_state`、`jlv_live_vote`、`jlv_live_command`、`jlv_live_history` 的名稱與參數；改後端時要維持相容，或同時送改這裡的 PR。
- `config.mjs` 只放 Supabase 網址與 publishable key（公開用），不可放 service role 或任何私密金鑰。
- 控制函式是公開 RPC：入口放在登入後的工具箱只是把入口藏起來，不是權限控管。
- 操作說明與後端 SQL 見 jokes-on-me repo 的 `live-vote/README.md`、`supabase-live.sql`。
- 2026-12-17：輸贏附帶（勝隊獎勵／輸隊懲罰）從「投影與效果」（只記在這台瀏覽器）搬進「本場設定」，按「儲存本場設定」經 `jlv_live_command` 的 `save` 存進場次的 `stakeType`、`stake`，所有投影裝置顯示一致。收盤後存的設定和隊伍一樣放在 `next_settings`，下一輪開始才套用。後端要先套 jokes-on-me 的 `live-vote/supabase-stake-migration.sql`；還沒套之前，場次沒有這兩個欄位，畫面退回這台瀏覽器記住的文字（和以前一樣），不會壞。本場預設懲罰同時換成「要做出芭樂設計的超恥一發役！」，各台瀏覽器第一次載入新版時會換掉舊的「要穿囚服拍照！」。
