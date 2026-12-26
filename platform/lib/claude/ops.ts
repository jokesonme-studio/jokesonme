// Claude 查總覽、記待辦與行程用的整理與檢查（spec claude-ticket-tools「Agent overview」「Agent todo and event operations」）。純函式。
import type { AgendaItem } from "../calendar/uploads.ts";
import { addDays, isRealDate } from "../dates.ts";
import type { TurnItem } from "../home.ts";
import { resolveShow, showNotFound } from "../note-filter.ts";
import type { TodoView } from "../todos.ts";

const KIND = { show: "演出", event: "內部行程", todo: "待辦", video: "上片" } as const;
export const TODO_TITLE_MAX = 200;

/** 記帳不經過 API：給一個填好文字的網頁連結，金額、分類與分配由本人看過再存。 */
export const moneyFormUrl = (origin: string, text = ""): string => `${origin}/home?capture=money&text=${encodeURIComponent(text)}`;

type TurnView =
  | { kind: "todo"; todoId: string; title: string; show: string | null; dueDate: string | null; overdue: boolean; url: string }
  | { kind: "ticket"; title: string; status: string; next: string; url: string };

export function turnView(items: readonly TurnItem[], origin: string): TurnView[] {
  return items.flatMap((t): TurnView[] => {
    if (t.kind === "money") return []; // 金鑰碰不到財務
    if (t.kind === "todo") return [{ kind: "todo" as const, todoId: t.id, title: t.title, show: t.source, dueDate: t.dueDate, overdue: t.overdue, url: `${origin}/todos` }];
    return [{ kind: "ticket" as const, title: t.title, status: t.source, next: t.action, url: origin + t.href }];
  });
}

/** 今天起七天，每天都列出來（沒事就是空清單），讓人看得出是「沒排」不是「漏了」。 */
export function weekView(days: ReadonlyMap<string, readonly AgendaItem[]>, today: string) {
  return Array.from({ length: 7 }, (_, i) => {
    const date = addDays(today, i);
    return { date, items: (days.get(date) ?? []).map((x) => ({ kind: x.kind, kindLabel: KIND[x.kind], time: x.time ?? null, title: x.title })) };
  });
}

export function todoView(t: TodoView, name: (id: string) => string) {
  return { id: t.id, title: t.title, dueDate: t.dueDate, show: t.show?.name ?? null, assignees: t.assignees.map(name), done: !!t.doneAt };
}

type Person = { id: string; name: string };
/** 待辦的輸入：沒寫負責人就是本人；人名、演出名稱與日期對不上就說清楚哪裡不對，不自己猜。 */
export function parseTodo(body: Record<string, unknown>, ctx: { me: string; people: readonly Person[]; shows: { id: string; name: string }[] }):
  { ok: true; value: { title: string; dueDate: string | null; show: { id: string; name: string } | null; assignees: string[] } } | { ok: false; error: string } {
  const no = (error: string) => ({ ok: false as const, error });
  const title = typeof body.title === "string" ? body.title.trim() : "";
  if (!title) return no("請填寫待辦內容");
  if (title.length > TODO_TITLE_MAX) return no(`待辦內容最多 ${TODO_TITLE_MAX} 字`);
  const due = body.due_date ?? null;
  if (due !== null && (typeof due !== "string" || !isRealDate(due))) return no("日期格式要像 2027-01-07");
  let show: { id: string; name: string } | null = null;
  if (body.show !== undefined && body.show !== null && body.show !== "") {
    if (typeof body.show !== "string") return no("show 要是演出名稱或 id");
    const s = resolveShow(ctx.shows, body.show);
    if (!s) return no(showNotFound(body.show));
    show = { id: s.id, name: s.name };
  }
  let assignees = [ctx.me];
  if (body.assignees !== undefined && body.assignees !== null) {
    if (!Array.isArray(body.assignees) || !body.assignees.every((x): x is string => typeof x === "string")) return no("assignees 要是成員名稱的清單");
    const ids: string[] = [];
    for (const raw of body.assignees) {
      const hit = ctx.people.filter((p) => p.name === raw.trim());
      if (hit.length > 1) return no(`有 ${hit.length} 個帳號都叫${raw.trim()}，請到網頁上指派`);
      if (!hit.length) return no(`找不到這位成員：${raw.trim()}。可以指派的有：${ctx.people.map((p) => p.name).join("、")}`);
      ids.push(hit[0].id);
    }
    assignees = [...new Set(ids)];
  }
  return { ok: true, value: { title, dueDate: due as string | null, show, assignees } };
}
