// 最後更新：2026-12-14 07:48（台北時間）
// 誰幫忙的：看笑小柏 worker（Antigravity）
// 修改摘要：開發種子資料補上「廠商資訊」、「看我笑話營運」與含縮圖／多行 Markdown 的範例筆記。
// 開發資料庫的種子資料（spec local-dev-environment「Development seed data」）。
// 只在 JK_ENV=development 時執行；只新增或更新固定 id 的假資料，從不刪除任何資料。
// 最壞情況（連錯資料庫）也只是多出幾列假資料，可以手動移除。
// 用法：npm run db:seed-dev（從 platform/.env.local 讀 JK_ENV 與 SUPABASE_DB_URL）
import pg from "pg";

if (process.env.JK_ENV !== "development") {
  console.error("拒絕執行：種子資料只能寫進開發用資料庫。請確認 platform/.env.local 是開發用的金鑰，並有 JK_ENV=development。");
  process.exit(1);
}
const url = process.env.SUPABASE_DB_URL;
if (!url) {
  console.error("拒絕執行：沒有設定 SUPABASE_DB_URL（開發用 Supabase 的資料庫連線字串）。");
  process.exit(1);
}

const USERS = [
  { id: "dev-admin", name: "開發管理員", role: "admin" },
  { id: "dev-member", name: "開發成員", role: "member" },
  { id: "dev-finance", name: "開發財務夥伴", role: "finance_partner" },
] as const;

const TICKETS = [
  {
    id: "00000000-0000-4000-8000-00000000d001",
    title: "範例：財務頁加匯出按鈕",
    category: "feature",
    description: "現在怎樣：財務頁只能看，不能匯出。\n\n希望變成：可以下載 Excel。\n\n做完看得到什麼（驗收）：財務頁右上角有「匯出」，點了會下載檔案。\n\n誰會用、誰看得到：管理員與成員。\n",
    reporter: "dev-member",
  },
  {
    id: "00000000-0000-4000-8000-00000000d002",
    title: "範例：行事曆週末顏色太淡",
    category: "bug",
    description: "現在怎樣：週末日期在手機上幾乎看不到。\n\n希望變成：週末日期跟平日一樣清楚。\n\n做完看得到什麼（驗收）：手機版行事曆週六日的數字清楚可讀。\n\n誰會用、誰看得到：所有成員。\n",
    reporter: "dev-admin",
  },
] as const;

const IDEAS = [
  {
    id: "00000000-0000-4000-8000-00000000a001",
    text: "# 大廳音響與燈光廠商聯絡\n- 聯絡人：阿宏（0912-345-678）\n- 帶狀月號含 4 支無線麥＋前區面光，單場報價 $14,000\n- 進場需提前 2 小時測音，彩排完要鎖定接收器頻率\n- 下次問能不能談季約折扣",
    author: "dev-admin",
    category: "廠商資訊",
    imageUrl: null,
    createdAt: "2026-12-06T04:00:00Z",
    updatedAt: "2026-12-13T12:30:00Z",
  },
  {
    id: "00000000-0000-4000-8000-00000000a002",
    text: "# 印刷與周邊合作廠商清單\n1. **明信片／入場券**：快印工坊（象牙卡 300P，3 個工作天交件）\n2. **貼紙／小卡**：大安印刷行，最低印量 200 張\n3. **海報 A1**：急件可當日取件，檔案留 3mm 出血",
    author: "dev-member",
    category: "廠商資訊",
    imageUrl: null,
    createdAt: "2026-12-09T09:15:00Z",
    updatedAt: "2026-12-12T11:00:00Z",
  },
  {
    id: "00000000-0000-4000-8000-00000000a003",
    text: "# 2027 演出宣傳節奏與社群規範\n- 演出前 4 週：開賣主視覺＋早鳥貼文\n- 演出前 2 週：剪 2 支 30 秒段子短片（直式 9:16）\n- 演出前 3 天：提醒入場時間、交通方式與現場加購規則\n- 演出後 48 小時內：發大合照與感謝限動",
    author: "dev-admin",
    category: "看我笑話營運",
    imageUrl: "/love-improv/profiles/thumbs/柏文.jpg",
    createdAt: "2026-12-10T06:20:00Z",
    updatedAt: "2026-12-13T11:45:00Z",
  },
  {
    id: "00000000-0000-4000-8000-00000000a004",
    text: "# 現場報到動線優化\n觀眾掃 QR Code 時常卡在樓梯口，之後把報到桌往右移 1.5 公尺，並準備一張「先開票券畫面」立牌。",
    author: "dev-member",
    category: "看我笑話營運",
    imageUrl: null,
    createdAt: "2026-12-07T08:00:00Z",
    updatedAt: "2026-12-07T08:00:00Z",
  },
  {
    id: "00000000-0000-4000-8000-00000000a005",
    text: "# 漫才暖場梗：超商結帳的十個問題\n店員連珠炮問會員、載具、袋子、集點、加購、加熱、統編，客人只想買一瓶水卻像在做身家調查。\n\n- 轉折：最後反過來問店員「那你要不要加我的 LINE？」\n- 收尾回到「我就買一瓶 20 元的水！」",
    author: "dev-member",
    category: null,
    imageUrl: "/love-improv/profiles/thumbs/傑哥.jpg",
    createdAt: "2026-12-11T14:10:00Z",
    updatedAt: "2026-12-13T10:20:00Z",
  },
  {
    id: "00000000-0000-4000-8000-00000000a006",
    text: "# 觀察型段子：高鐵自由座心理戰\n大家站在車廂門口假裝滑手機，其實眼角都在算哪一排乘客已經把桌上咖啡收進包包裡。",
    author: "dev-admin",
    category: null,
    imageUrl: null,
    createdAt: "2026-12-05T03:30:00Z",
    updatedAt: "2026-12-13T13:10:00Z",
  },
] as const;

const client = new pg.Client({ connectionString: url });
await client.connect();
try {
  await client.query("begin");
  await client.query("set local app.actor = 'dev-seed'");
  for (const u of USERS) {
    await client.query(
      `insert into users (id, display_name, member_name, role, status, approved_at)
       values ($1, $2, $2, $3, 'approved', now())
       on conflict (id) do update set display_name = excluded.display_name, member_name = excluded.member_name,
         role = excluded.role, status = 'approved'`,
      [u.id, u.name, u.role],
    );
  }
  for (const t of TICKETS) {
    const { rowCount } = await client.query(
      `insert into dev_tickets (id, title, category, description, reporter_id)
       values ($1, $2, $3, $4, $5) on conflict (id) do nothing`,
      [t.id, t.title, t.category, t.description, t.reporter],
    );
    if (rowCount) {
      await client.query(`insert into dev_ticket_events (ticket_id, actor_id, action) values ($1, $2, 'create')`, [t.id, t.reporter]);
    }
  }
  for (const i of IDEAS) {
    await client.query(
      `insert into ideas (id, text, author_user_id, show_id, category, image_url, created_at, updated_at)
       values ($1, $2, $3, null, $4, $5, $6, $7)
       on conflict (id) do nothing`,
      [i.id, i.text, i.author, i.category, i.imageUrl, i.createdAt, i.updatedAt],
    );
  }
  await client.query("commit");
  console.log("種子資料完成：dev-admin、dev-member、dev-finance、2 張範例票與 6 則範例筆記。");
  console.log("本機登入：http://localhost:3000/api/dev/login?as=dev-member&next=/tickets");
} catch (err) {
  await client.query("rollback");
  throw err;
} finally {
  await client.end();
}
