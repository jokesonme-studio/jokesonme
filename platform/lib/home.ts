// 首頁「輪到你」（spec home-dashboard「My turn list」）：晚了的待辦 → 開發票 → 其他待辦（依到期日，沒日期的最後）。純函式。
// Oen 待核准是誰都能做的事，不算「輪到你」，數字放在導覽的「錢」。
import type { AgendaItem } from "./calendar/uploads.ts";
import { addDays } from "./dates.ts";
import { compareTodos } from "./todos.ts";

export type TurnTodo = { id: string; title: string; dueDate: string | null; createdAt: string; showName: string | null };
export type TurnTicket = { number: number; title: string; state: "review" | "develop" | "merged"; pr?: number };
export type TurnItem =
  | { kind: "todo"; key: string; id: string; title: string; source: string | null; dueDate: string | null; overdue: boolean }
  | { kind: "ticket"; key: string; title: string; source: string; action: string; href: string };

export const TURN_ROWS = 6;

const TICKET: Record<TurnTicket["state"], (t: TurnTicket) => { source: string; action: string }> = {
  review: () => ({ source: "等你驗收", action: "去驗收" }),
  develop: () => ({ source: "你認領、開發中", action: "打開" }),
  merged: (t) => ({ source: `PR #${t.pr} 已合併，等你交付`, action: "去交付" }),
};

export function turnItems({ today, todos, tickets }: { today: string; todos: TurnTodo[]; tickets: TurnTicket[] }): TurnItem[] {
  const rows = [...todos].sort(compareTodos).map((t) => ({
    kind: "todo" as const, key: `todo-${t.id}`, id: t.id, title: t.title, source: t.showName, dueDate: t.dueDate, overdue: !!t.dueDate && t.dueDate < today,
  }));
  return [
    ...rows.filter((t) => t.overdue),
    ...[...tickets].sort((a, b) => a.number - b.number).map((t) => ({
      kind: "ticket" as const, key: `ticket-${t.number}`, title: `J-${t.number} ${t.title}`, ...TICKET[t.state](t), href: `/tickets?t=${t.number}`,
    })),
    ...rows.filter((t) => !t.overdue),
  ];
}

/** 你的這七天：演出和內部行程大家都要到，加上你自己有截止日的待辦；上片不是個人行程，留在行程頁。 */
export function myWeek(days: ReadonlyMap<string, readonly AgendaItem[]>, mine: readonly { title: string; dueDate: string | null }[], today: string): { d: string; items: AgendaItem[] }[] {
  return Array.from({ length: 7 }, (_, i) => {
    const d = addDays(today, i);
    return { d, items: [...(days.get(d) ?? []).filter((x) => x.kind === "show" || x.kind === "event"), ...mine.filter((t) => t.dueDate === d).map((t) => ({ kind: "todo" as const, date: d, time: null, title: t.title }))] };
  });
}
