// 某段日期的演出（公開日曆）、內部行程與上片。月曆、首頁「這七天」、agent 查詢共用，三邊看到的一定一樣。
import { listEvents, type EventRow } from "../events.ts";
import type { Actor } from "../supabase.ts";
import { buildDays } from "./days.ts";
import { showCalendarFeed } from "./feed.ts";
import { eventsInRange } from "./ics.ts";
import { withUploads, type AgendaItem } from "./uploads.ts";

export type Agenda = { days: Map<string, AgendaItem[]>; events: EventRow[]; feed: Awaited<ReturnType<typeof showCalendarFeed>> };
export const KIND_LABEL: Record<AgendaItem["kind"], string> = { show: "演出", event: "內部行程", todo: "待辦", video: "上片" };

export async function loadAgenda(actor: Actor, from: string, to: string): Promise<Agenda> {
  const [feed, events] = await Promise.all([showCalendarFeed(), listEvents(actor, from, to)]);
  const shows = "text" in feed ? eventsInRange(feed.text, from, to) : [];
  // 2026-12-21 Jesse：演出待辦不放行事曆，待辦一律傳空陣列
  return { days: withUploads(buildDays(from, to, shows, events, []), from, to), events, feed };
}
