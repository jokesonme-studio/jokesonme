// 最後更新：2026-12-21
// 誰幫忙的：Claude Code（Claude Opus 5.5）
// 修改摘要：新增 YouTube 頻道影片排程（/youtube-schedule）的靜態資料：14 週每週三上片排程、重點摘要、篩選分類、3/17 空窗期補片方案。
//
// YouTube 頻道影片排程（/youtube-schedule）。比照 lib/commercial-deals.ts：刻意不進資料庫，改內容只要改這個檔案再部署。
// 來源：Google Doc《看我笑話 x 面白剪輯需求說明》與 11 月號～After Party 問卷。
// 原則：一個企劃一支片、每週三固定上片。日期、數字一律照來源，不要推算改寫。
//
// 怎麼更新：
//   1. 改 YOUTUBE_SCHEDULE 陣列；category 決定出現在哪個篩選：
//        "scheduled" 已排入剪輯（剪輯文件已有）
//        "upcoming"  待排入 11 月號～AP
//        "gap"       空窗期與銜接
//   2. tone 決定狀態標籤顏色；highlight 表示要特別突顯的列（焦點／空窗）。
//   3. 跑 npm test，lib/youtube-schedule.test.ts 會檢查筆數、週三、日期遞增與各分類筆數，改了記得一起改測試。

export type ScheduleCategory = "scheduled" | "upcoming" | "gap";
export type ScheduleFilter = "all" | ScheduleCategory;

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
  /** 影片／企劃標題。 */
  title: string;
  status: string;
  tone: StatusTone;
  category: ScheduleCategory;
  note: string;
  /** 特別突顯：focus＝焦點（1/27 看我訪談）、gap＝空窗提醒。 */
  highlight?: "focus" | "gap";
};

export const SCHEDULE_FILTERS: readonly { key: ScheduleFilter; label: string }[] = [
  { key: "all", label: "全部" },
  { key: "scheduled", label: "已排入剪輯" },
  { key: "upcoming", label: "待排入 11 月號～AP" },
  { key: "gap", label: "空窗期與銜接" },
];

export type SummaryCard = { key: string; label: string; value: string; sub: string; tone?: "focus" | "gap" };

/** 重點摘要卡（4 張）。 */
export const SCHEDULE_SUMMARY: readonly SummaryCard[] = [
  { key: "scheduled-until", label: "目前已排到", value: "2027/01/06（三）", sub: "剪輯文件已排 3 支" },
  { key: "remaining", label: "11 月號～AP 剩餘", value: "9 支", sub: "可上到 2027/03/10" },
  { key: "interview", label: "《看我訪談》上片日", value: "2027/01/27（三）", sub: "來賓志祺", tone: "focus" },
  { key: "gap", label: "空窗期提醒", value: "3/17 空窗 1 週", sub: "3/24 接 3/14 現代問題首支", tone: "gap" },
];

/** 14 週每週三上片排程。 */
export const YOUTUBE_SCHEDULE: readonly ScheduleWeek[] = [
  { no: 1, date: "2026-12-23", dateLabel: "2026/12/23（三）", series: "第 2 季 10 月號", title: "《看我觸發》", status: "已排入剪輯文件", tone: "done", category: "scheduled", note: "10 月號最後一支企劃（含橘色成果發表）" },
  { no: 2, date: "2026-12-30", dateLabel: "2026/12/30（三）", series: "現代問題維修中心", title: "維修中心 ep11", status: "已排入剪輯文件", tone: "done", category: "scheduled", note: "子毅剪輯中" },
  { no: 3, date: "2027-01-06", dateLabel: "2027/01/06（三）", series: "現代問題維修中心", title: "維修中心 ep12", status: "已排入剪輯文件", tone: "done", category: "scheduled", note: "既有剪輯文件最後一格" },
  { no: 4, date: "2027-01-13", dateLabel: "2027/01/13（三）", series: "第 2 季 11 月號", title: "《看我欺騙》（企劃 1）", status: "待排入剪輯", tone: "pending", category: "upcoming", note: "11 月號企劃 2《看我名場面・心動篇》已於 2026/12/2 提前上片" },
  { no: 5, date: "2027-01-20", dateLabel: "2027/01/20（三）", series: "第 2 季 11 月號", title: "《看我烙人》（企劃 3）", status: "待排入剪輯", tone: "pending", category: "upcoming", note: "11 月號剩餘最後一支" },
  { no: 6, date: "2027-01-27", dateLabel: "2027/01/27（三）", series: "第 2 季 12 月號", title: "《看我訪談》（企劃 1｜來賓志祺）", status: "目標上片日", tone: "target", category: "upcoming", note: "按順序排定 1/27（三）上片；同日晚上與 Karren 開會", highlight: "focus" },
  { no: 7, date: "2027-02-03", dateLabel: "2027/02/03（三）", series: "第 2 季 12 月號", title: "《看我心臟病》（企劃 2）", status: "待排入剪輯", tone: "pending", category: "upcoming", note: "年前最後一個週三" },
  { no: 8, date: "2027-02-10", dateLabel: "2027/02/10（三）", series: "第 2 季 12 月號", title: "《看我壞孩子》（企劃 3）", status: "春節連假期間", tone: "holiday", category: "upcoming", note: "農曆初五補假，需年前先完成剪輯與預約上架" },
  { no: 9, date: "2027-02-17", dateLabel: "2027/02/17（三）", series: "2026 After Party", title: "《看我私訊 2.0》（企劃 1）", status: "待排入剪輯", tone: "pending", category: "upcoming", note: "年後開工首支" },
  { no: 10, date: "2027-02-24", dateLabel: "2027/02/24（三）", series: "2026 After Party", title: "《看我是誰・特別篇》（企劃 2）", status: "待排入剪輯", tone: "pending", category: "upcoming", note: "After Party 第 2 支" },
  { no: 11, date: "2027-03-03", dateLabel: "2027/03/03（三）", series: "2026 After Party", title: "《看我互搞》（企劃 3）", status: "待排入剪輯", tone: "pending", category: "upcoming", note: "After Party 第 3 支" },
  { no: 12, date: "2027-03-10", dateLabel: "2027/03/10（三）", series: "2026 After Party", title: "《看我寵粉 2.0》（企劃 4）", status: "既有企劃最後一支", tone: "last", category: "upcoming", note: "9 支正式企劃到此剛好上完" },
  { no: 13, date: "2027-03-17", dateLabel: "2027/03/17（三）", series: "空窗期（缺 1 支）", title: "待定補片（After Party 交換穿搭／Karren 會議側錄／快閃紀錄／《會議記錄》）", status: "需補 1 支片", tone: "gap", category: "gap", note: "若「交換穿搭」獨立成片即可直接補滿，零空窗銜接 3/24", highlight: "gap" },
  { no: 14, date: "2027-03-24", dateLabel: "2027/03/24（三）", series: "現代問題維修中心 3 月號", title: "3/14 演出首支上片（預計）", status: "新季接上", tone: "next", category: "gap", note: "3/14 演出後 10 天上片，進入 2027 常態檔期" },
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

/** 依分類篩選，照陣列（上片）順序；"all" 回傳全部。 */
export function scheduleByFilter(filter: ScheduleFilter, weeks: readonly ScheduleWeek[] = YOUTUBE_SCHEDULE): ScheduleWeek[] {
  return filter === "all" ? [...weeks] : weeks.filter((w) => w.category === filter);
}

/** 各篩選的筆數。 */
export function scheduleCounts(weeks: readonly ScheduleWeek[] = YOUTUBE_SCHEDULE): Record<ScheduleFilter, number> {
  const counts: Record<ScheduleFilter, number> = { all: weeks.length, scheduled: 0, upcoming: 0, gap: 0 };
  for (const w of weeks) counts[w.category] += 1;
  return counts;
}

/** 合法的篩選值；不合法回 "all"。 */
export function parseScheduleFilter(v: unknown): ScheduleFilter {
  return SCHEDULE_FILTERS.some((f) => f.key === v) ? (v as ScheduleFilter) : "all";
}
