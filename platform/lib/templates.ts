// 演出提醒（spec: show-todo-templates）：月號建立時，把範本整理成一則掛在那場演出的筆記；不產生待辦。
import { createHash } from "node:crypto";
import { db, type Actor } from "./supabase.ts";
import { todayInTaipei } from "./dates.ts";
import { validateNoteText } from "./note-filter.ts";

export type TemplateItem = { id: string; title: string; offsetDays: number; defaultAssignee: string | null; sortOrder: number };

export async function listTemplateItems(actor: Actor, showType = "monthly"): Promise<TemplateItem[]> {
  const { data, error } = await db(actor)
    .from("show_template_items")
    .select("id, title, offset_days, default_assignee, sort_order, show_templates!inner(show_type)")
    .eq("show_templates.show_type", showType)
    .order("sort_order");
  if (error) throw new Error(`list template: ${error.message}`);
  return (data ?? []).map((r: { id: string; title: string; offset_days: number; default_assignee: string | null; sort_order: number }) => ({
    id: r.id, title: r.title, offsetDays: r.offset_days, defaultAssignee: r.default_assignee, sortOrder: r.sort_order,
  }));
}

export const offsetLabel = (d: number) => (d < 0 ? `演出前 ${-d} 天` : d > 0 ? `演出後 ${d} 天` : "演出當天");

export const REMINDER_TITLE = "演出提醒";

/** 純函式：範本 → 一則筆記的內容。只寫「演出前幾天」不寫日期，改演出日也不會過時。範本是空的回 null。 */
export function reminderNoteText(items: TemplateItem[]): string | null {
  if (!items.length) return null;
  const sorted = [...items].sort((a, b) => a.offsetDays - b.offsetDays || a.sortOrder - b.sortOrder);
  const lines = [`# ${REMINDER_TITLE}`];
  let last: number | null = null;
  for (const i of sorted) {
    if (i.offsetDays !== last) lines.push("", `**${offsetLabel(i.offsetDays)}**`);
    last = i.offsetDays;
    lines.push(`- ${i.defaultAssignee ? `${i.defaultAssignee}：` : ""}${i.title}`);
  }
  return lines.join("\n");
}

/** 每場演出固定的筆記 id：同一場不管存幾次、筆記被改過／封存／搬走，都不會再長出第二則（筆記不會被硬刪）。 */
export function reminderNoteId(showId: string): string {
  const h = createHash("sha256").update(`show-reminder:${showId}`).digest("hex");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-8${h.slice(13, 16)}-8${h.slice(17, 20)}-${h.slice(20, 32)}`;
}

/** 是不是還掛在原本那場的提醒筆記。每場內容都差不多，所以只在那場演出頁出現，不進筆記頁的清單。 */
export function isReminderNote(note: { id: string; showId: string | null }): boolean {
  return !!note.showId && note.id === reminderNoteId(note.showId);
}

/** 月號、有演出日、還沒演完才要提醒筆記。 */
export function needsReminder(show: { type: string; performance_date: string | null }, today: string): boolean {
  return show.type === "monthly" && !!show.performance_date && show.performance_date >= today;
}

/** 需要時建立這場的提醒筆記；已經有過就什麼都不做。回傳有沒有新建。作者留空：不是誰寫的，也不會跑進個人首頁。 */
export async function ensureReminderNote(actor: Actor, showId: string, today: string = todayInTaipei()): Promise<boolean> {
  const client = db(actor);
  const { data: show, error } = await client.from("shows").select("type, performance_date").eq("id", showId).single();
  if (error || !show) throw new Error(`read show: ${error?.message}`);
  if (!needsReminder(show, today)) return false;
  const text = reminderNoteText(await listTemplateItems(actor, "monthly"));
  if (!text) return false;
  const check = validateNoteText(text);
  if (!check.ok) throw new Error(`reminder note: ${check.error}`);
  const { data, error: e } = await client
    .from("ideas")
    .upsert({ id: reminderNoteId(showId), text: check.value, show_id: showId, author_user_id: null }, { onConflict: "id", ignoreDuplicates: true })
    .select("id");
  if (e) throw new Error(`create reminder note: ${e.message}`);
  return !!data?.length;
}
