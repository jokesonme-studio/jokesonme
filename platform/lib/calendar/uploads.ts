// 把排定的上片加進月曆與首頁的「這七天」（spec workspace-grouping「Uploads appear on the calendar」）。
// 刻意不放進 buildDays：那個函式也給 LINE 摘要用，上片不該出現在 LINE 訊息裡。
import type { DayItem } from "./days.ts";
import { uploads, type ScheduleWeek } from "../youtube-schedule.ts";

export type AgendaItem = DayItem | { kind: "video"; date: string; time: null; title: string; id?: undefined; href: string };

/** 每天的清單後面接上當天的影片；缺片的那週不會出現。不改動傳進來的 days。 */
export function withUploads(days: ReadonlyMap<string, DayItem[]>, from: string, to: string, weeks?: readonly ScheduleWeek[]): Map<string, AgendaItem[]> {
  const out = new Map<string, AgendaItem[]>([...days].map(([d, items]) => [d, [...items]]));
  for (const w of uploads(weeks)) {
    if (w.date < from || w.date > to) continue;
    out.set(w.date, [...(out.get(w.date) ?? []), { kind: "video", date: w.date, time: null, title: w.title, href: "/youtube-schedule" }]);
  }
  return out;
}
