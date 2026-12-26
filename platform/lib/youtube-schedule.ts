// 最後更新：2026-12-21
// 誰幫忙的：Claude Code（Claude Opus 5.5）
// 修改摘要：新增 YouTube 頻道影片排程（/youtube-schedule）的靜態資料：14 週每週三上片排程、重點摘要、篩選分類、3/17 空窗期補片方案。
//
// YouTube 頻道影片排程（/youtube-schedule）。比照 lib/commercial-deals.ts：刻意不進資料庫，改內容只要改這個檔案再部署。
// 來源：Google Doc《看我笑話 x 面白剪輯需求說明》與 11 月號～After Party 問卷。
// 原則：一個企劃一支片、每週三固定上片。日期、數字一律照來源，不要推算改寫。
//
// 怎麼更新：
//   1. 改 YOUTUBE_SCHEDULE 陣列；category：
//        "scheduled" 已排入剪輯（剪輯文件已有）→ 畫面顯示「剪輯中」
//        "upcoming"  待排入 11 月號～AP → 「待剪」
//        "gap"       空窗期與銜接
//      showId 填影片來自哪一場演出（沒有特定場次填 null），首頁、月曆、演出頁與上片規劃都讀這一份。
//   2. highlight：focus＝重點片、gap＝缺片（不算一支片，不會出現在月曆）。
//   3. 跑 npm test，lib/youtube-schedule.test.ts 會檢查筆數、週三、日期遞增與各分類筆數，改了記得一起改測試。

export type ScheduleCategory = "scheduled" | "upcoming" | "gap";

/** 狀態標籤的視覺分類。 */
export type StatusTone = "done" | "pending" | "target" | "holiday" | "last" | "gap" | "next";

export type ScheduleWeek = {
  /** 序號，1 起算。 */
  no: number;
  /** ISO 日期（YYYY-MM-DD），給排序與檢查用。 */
  date: string;
  /** 畫面顯示的日期，例如「2026/12/23（三）」。 */
  dateLabel: string;
  /** 所屬場次。 */
  series: string;
  /** 來自哪一場演出（shows.id）；沒有特定場次就是 null。不能用名稱比對：兩個系列都有「第 2 季 10 月號」。 */
  showId: string | null;
  /** 影片／企劃標題。 */
  title: string;
  status: string;
  tone: StatusTone;
  category: ScheduleCategory;
  note: string;
  /** 特別突顯：focus＝焦點（1/27 看我訪談）、gap＝空窗提醒。 */
  highlight?: "focus" | "gap";
};

/** 影片來自哪一場演出（正式庫 shows.id，2026-12-26 以唯讀查詢對過名稱與日期）。維修中心 ep11、ep12 沒有對應的單一場次。 */
const SHOW = {
  oct: "ec3f4e69-31ce-4330-a617-dec724d2d6cd", // 看我笑話 第 2 季 10 月號
  nov: "4435226c-6f75-4e29-9ead-7caf8f301da5", // 看我笑話 第 2 季 11 月號
  dec: "a9edd1cc-7c4e-4601-a58b-36dadf15e5e0", // 看我笑話 第 2 季 12 月號
  afterParty: "613349ae-b278-45b6-a419-a5182b0a9f44", // 看我笑話 2026 After Party
  repairMar: "5692ee01-1113-4627-bb1e-6dcc8a4e6721", // 現代問題維修中心 第 2 季 3 月號
} as const;

/** 14 週每週三上片排程。 */
export const YOUTUBE_SCHEDULE: readonly ScheduleWeek[] = [
  { no: 1, showId: SHOW.oct, date: "2026-12-23", dateLabel: "2026/12/23（三）", series: "第 2 季 10 月號", title: "《看我觸發》", status: "已排入剪輯文件", tone: "done", category: "scheduled", note: "10 月號最後一支企劃（含橘色成果發表）" },
  { no: 2, showId: null, date: "2026-12-30", dateLabel: "2026/12/30（三）", series: "現代問題維修中心", title: "維修中心 ep11", status: "已排入剪輯文件", tone: "done", category: "scheduled", note: "子毅剪輯中" },
  { no: 3, showId: null, date: "2027-01-06", dateLabel: "2027/01/06（三）", series: "現代問題維修中心", title: "維修中心 ep12", status: "已排入剪輯文件", tone: "done", category: "scheduled", note: "既有剪輯文件最後一格" },
  { no: 4, showId: SHOW.nov, date: "2027-01-13", dateLabel: "2027/01/13（三）", series: "第 2 季 11 月號", title: "《看我欺騙》（企劃 1）", status: "待排入剪輯", tone: "pending", category: "upcoming", note: "11 月號企劃 2《看我名場面・心動篇》已於 2026/12/2 提前上片" },
  { no: 5, showId: SHOW.nov, date: "2027-01-20", dateLabel: "2027/01/20（三）", series: "第 2 季 11 月號", title: "《看我烙人》（企劃 3）", status: "待排入剪輯", tone: "pending", category: "upcoming", note: "11 月號剩餘最後一支" },
  { no: 6, showId: SHOW.dec, date: "2027-01-27", dateLabel: "2027/01/27（三）", series: "第 2 季 12 月號", title: "《看我訪談》（企劃 1｜來賓志祺）", status: "目標上片日", tone: "target", category: "upcoming", note: "按順序排定 1/27（三）上片；同日晚上與 Karren 開會", highlight: "focus" },
  { no: 7, showId: SHOW.dec, date: "2027-02-03", dateLabel: "2027/02/03（三）", series: "第 2 季 12 月號", title: "《看我心臟病》（企劃 2）", status: "待排入剪輯", tone: "pending", category: "upcoming", note: "年前最後一個週三" },
  { no: 8, showId: SHOW.dec, date: "2027-02-10", dateLabel: "2027/02/10（三）", series: "第 2 季 12 月號", title: "《看我壞孩子》（企劃 3）", status: "春節連假期間", tone: "holiday", category: "upcoming", note: "農曆初五補假，需年前先完成剪輯與預約上架" },
  { no: 9, showId: SHOW.afterParty, date: "2027-02-17", dateLabel: "2027/02/17（三）", series: "2026 After Party", title: "《看我私訊 2.0》（企劃 1）", status: "待排入剪輯", tone: "pending", category: "upcoming", note: "年後開工首支" },
  { no: 10, showId: SHOW.afterParty, date: "2027-02-24", dateLabel: "2027/02/24（三）", series: "2026 After Party", title: "《看我是誰・特別篇》（企劃 2）", status: "待排入剪輯", tone: "pending", category: "upcoming", note: "After Party 第 2 支" },
  { no: 11, showId: SHOW.afterParty, date: "2027-03-03", dateLabel: "2027/03/03（三）", series: "2026 After Party", title: "《看我互搞》（企劃 3）", status: "待排入剪輯", tone: "pending", category: "upcoming", note: "After Party 第 3 支" },
  { no: 12, showId: SHOW.afterParty, date: "2027-03-10", dateLabel: "2027/03/10（三）", series: "2026 After Party", title: "《看我寵粉 2.0》（企劃 4）", status: "既有企劃最後一支", tone: "last", category: "upcoming", note: "9 支正式企劃到此剛好上完" },
  { no: 13, showId: null, date: "2027-03-17", dateLabel: "2027/03/17（三）", series: "空窗期（缺 1 支）", title: "待定補片（After Party 交換穿搭／Karren 會議側錄／快閃紀錄／《會議記錄》）", status: "需補 1 支片", tone: "gap", category: "gap", note: "若「交換穿搭」獨立成片即可直接補滿，零空窗銜接 3/24", highlight: "gap" },
  { no: 14, showId: SHOW.repairMar, date: "2027-03-24", dateLabel: "2027/03/24（三）", series: "現代問題維修中心 3 月號", title: "3/14 演出首支上片（預計）", status: "新季接上", tone: "next", category: "gap", note: "3/14 演出後 10 天上片，進入 2027 常態檔期" },
];

export type GapOption = { no: number; title: string; detail: string };

/** 3/17 空窗期四個補片方案。 */
export const GAP_OPTIONS: readonly GapOption[] = [
  { no: 1, title: "After Party《交換穿搭》獨立成片", detail: "最省力，若將交換穿搭獨立剪成一支，即可直接補滿 3/17，零空窗銜接 3/24。" },
  { no: 2, title: "Karren 形象照會議／拍攝側錄花絮", detail: "搭配 1/27 會議或 2 月底拍攝的幕後紀錄。" },
  { no: 3, title: "1–2 月快閃活動紀錄", detail: "若有辦快閃造勢活動，可直接剪成特別企劃。" },
  { no: 4, title: "新延伸節目《會議記錄》", detail: "作為新企劃試播或首集銜接檔期。" },
];

export const SCHEDULE_SOURCE = "Google Doc《看我笑話 x 面白剪輯需求說明》與 11 月號～After Party 問卷";
export const SCHEDULE_PRINCIPLE = "一個企劃一支片、每週三固定上片。";

export type UploadStatus = "已上片" | "剪輯中" | "待剪" | "重點片" | "缺片";
/** 畫面上的狀態：缺片不看日期；其他過了上片日就是已上片。 */
export function uploadStatus(w: Pick<ScheduleWeek, "date" | "category" | "highlight">, today: string): UploadStatus {
  if (w.highlight === "gap") return "缺片";
  if (w.date < today) return "已上片";
  if (w.highlight === "focus") return "重點片";
  return w.category === "scheduled" ? "剪輯中" : "待剪";
}

/** 真的有影片的週（缺片不算；3/24 雖然分類在「銜接」，仍是一支片）。 */
export const uploads = (weeks: readonly ScheduleWeek[] = YOUTUBE_SCHEDULE): ScheduleWeek[] => weeks.filter((w) => w.highlight !== "gap");
/** 今天或之後的第一支；排程用完就是 null。 */
export const nextUpload = (today: string, weeks: readonly ScheduleWeek[] = YOUTUBE_SCHEDULE): ScheduleWeek | null => uploads(weeks).find((w) => w.date >= today) ?? null;
/** 某一場演出的影片。 */
export const videosFor = (showId: string, weeks: readonly ScheduleWeek[] = YOUTUBE_SCHEDULE): ScheduleWeek[] => weeks.filter((w) => w.showId === showId);
/** 依月份分組，照上片順序。 */
export function scheduleByMonth(weeks: readonly ScheduleWeek[] = YOUTUBE_SCHEDULE): { month: string; weeks: ScheduleWeek[] }[] {
  const out: { month: string; weeks: ScheduleWeek[] }[] = [];
  for (const w of weeks) {
    const month = w.date.slice(0, 7);
    if (out.at(-1)?.month !== month) out.push({ month, weeks: [] });
    out.at(-1)!.weeks.push(w);
  }
  return out;
}
