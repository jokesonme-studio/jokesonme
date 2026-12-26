// 首頁「輪到你」（spec home-dashboard「My turn list」）：晚了的待辦 → Oen 待核准、開發票 → 其他待辦（依到期日，沒日期的最後）。純函式。
import { compareTodos } from "./todos.ts";

export type TurnTodo = { id: string; title: string; dueDate: string | null; createdAt: string; showName: string | null };
export type TurnTicket = { number: number; title: string; state: "review" | "develop" | "merged"; pr?: number };
export type TurnMoney = { showName: string | null; count: number };
export type TurnItem =
  | { kind: "todo"; key: string; id: string; title: string; source: string | null; dueDate: string | null; overdue: boolean }
  | { kind: "money" | "ticket"; key: string; title: string; source: string; action: string; href: string };

export const TURN_ROWS = 6;

const TICKET: Record<TurnTicket["state"], (t: TurnTicket) => { source: string; action: string }> = {
  review: () => ({ source: "等你驗收", action: "去驗收" }),
  develop: () => ({ source: "你認領、開發中", action: "打開" }),
  merged: (t) => ({ source: `PR #${t.pr} 已合併，等你交付`, action: "去交付" }),
};

export function turnItems({ today, todos, tickets, money }: { today: string; todos: TurnTodo[]; tickets: TurnTicket[]; money: TurnMoney[] }): TurnItem[] {
  const rows = [...todos].sort(compareTodos).map((t) => ({
    kind: "todo" as const, key: `todo-${t.id}`, id: t.id, title: t.title, source: t.showName, dueDate: t.dueDate, overdue: !!t.dueDate && t.dueDate < today,
  }));
  return [
    ...rows.filter((t) => t.overdue),
    ...money.map((m) => ({
      kind: "money" as const, key: `money-${m.showName ?? "none"}`, title: `Oen 有 ${m.count} 筆等你核准`, source: m.showName ?? "還沒對到演出", action: "去核准", href: "/finance/inbox",
    })),
    ...[...tickets].sort((a, b) => a.number - b.number).map((t) => ({
      kind: "ticket" as const, key: `ticket-${t.number}`, title: `J-${t.number} ${t.title}`, ...TICKET[t.state](t), href: `/tickets?t=${t.number}`,
    })),
    ...rows.filter((t) => !t.overdue),
  ];
}
