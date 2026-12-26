// 日期顯示一律用實際日期「M/D（週）」，不出現 D-3 這種相對寫法（spec: todo-board「Absolute date display」）。

const WEEKDAYS = ["日", "一", "二", "三", "四", "五", "六"] as const;

/** 解析資料庫的 date 字串（YYYY-MM-DD）。格式不對就丟錯，避免默默顯示錯日期。 */
function parseIsoDate(iso: string): { y: number; m: number; d: number } {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!match) throw new Error(`invalid date: ${iso}`);
  return { y: Number(match[1]), m: Number(match[2]), d: Number(match[3]) };
}

/** 2026-10-21 → 「10/21（三）」 */
export function formatMonthDay(iso: string): string {
  const { y, m, d } = parseIsoDate(iso);
  const weekday = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  return `${m}/${d}（${WEEKDAYS[weekday]}）`;
}

/** 截止日標籤：2026-10-21 → 「10/21（三）前」 */
export function formatDueLabel(iso: string): string {
  return `${formatMonthDay(iso)}前`;
}

/** 待辦的截止標籤：一律寫日期；還沒做完又過期的，再加晚了幾天。2026-12-21（今天 12/26）→ 「12/21（一）前・晚了 5 天」 */
export function formatDueStatus(iso: string, today: string, done: boolean): string {
  const late = done ? 0 : Math.round((Date.parse(`${today}T00:00:00Z`) - Date.parse(`${iso}T00:00:00Z`)) / 86400000);
  return late > 0 ? `${formatDueLabel(iso)}・晚了 ${late} 天` : formatDueLabel(iso);
}

/** 台北時間的今天（YYYY-MM-DD），排程判斷「今天」一律用這個。 */
export function todayInTaipei(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Taipei" }).format(now);
}

/** 時間戳記（ISO）→ 台北時間「10/3（六）上午10:25」，用在訊息來源顯示。 */
export function formatTaipeiDateTime(isoTimestamp: string): string {
  const d = new Date(isoTimestamp);
  const time = d.toLocaleTimeString("zh-TW", { timeZone: "Asia/Taipei", hour: "2-digit", minute: "2-digit" });
  return `${formatMonthDay(todayInTaipei(d))} ${time}`;
}

/** 日期加減天數：addDays("2026-10-24", -3) → "2026-10-21" */
export function addDays(iso: string, days: number): string {
  const { y, m, d } = parseIsoDate(iso);
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

/** 時間戳記（ISO）→ 台北時間「10/3（六）14:00」（24 小時制）。 */
export function formatTaipeiStamp(isoTimestamp: string): string {
  const d = new Date(isoTimestamp);
  const time = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Taipei", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(d);
  return `${formatMonthDay(todayInTaipei(d))} ${time}`;
}

export type DueUrgency = "overdue" | "soon" | "later" | "none";

/** 截止日急迫度（spec todo-board「Due date urgency colouring」；待辦清單在瀏覽器端用，所以放這裡不放 todos.ts）：過期／今天到三天內／之後；已完成或沒截止日不上色。日期都是 YYYY-MM-DD（台北）。 */
export function dueUrgency(dueDate: string | null, today: string, done: boolean): DueUrgency {
  if (!dueDate || done) return "none";
  if (dueDate < today) return "overdue";
  const soonLimit = new Date(Date.parse(`${today}T00:00:00Z`) + 3 * 86400000).toISOString().slice(0, 10);
  return dueDate <= soonLimit ? "soon" : "later";
}

/** 真的存在的日期（YYYY-MM-DD）；2027-02-30 這種瀏覽器會自動進位的日期不算。 */
export function isRealDate(v: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
  const t = Date.parse(`${v}T00:00:00Z`);
  return !Number.isNaN(t) && new Date(t).toISOString().slice(0, 10) === v;
}
