// 首頁「輪到你」與導覽數字的資料（spec home-dashboard「My turn list」）。layout 和首頁共用，同一次請求只讀一次。
import { cache } from "react";
import { listShows } from "./shows.ts";
import { listTodos } from "./todos.ts";
import { listTickets } from "./tickets/data.ts";
import { turnFor } from "./tickets/turn.ts";
import { mergedPrs } from "./tickets/github.ts";
import { todayInTaipei } from "./dates.ts";
import { turnItems, type TurnItem, type TurnTicket } from "./home.ts";
import type { Role } from "./auth/access.ts";

export const loadShows = cache((id: string) => listShows(`user:${id}`));
export const loadTodos = cache((id: string) => listTodos(`user:${id}`));

/** 某個來源讀不到就跳過它，其他照常顯示。 */
async function orEmpty<T>(what: string, p: Promise<T[]>, failed: string[]): Promise<T[]> {
  try {
    return await p;
  } catch (err) {
    console.error(`[輪到你] ${what}讀取失敗`, err);
    failed.push(what);
    return [];
  }
}

const sources = cache(async (id: string, role: Role) => {
  const failed: string[] = [];
  const [todos, tickets] = await Promise.all([
    orEmpty("待辦", loadTodos(id), failed), orEmpty("開發票", listTickets(`user:${id}`), failed),
  ]);
  return {
    failed,
    todos: todos.filter((t) => !t.doneAt && t.assignees.includes(id)).map((t) => ({ id: t.id, title: t.title, dueDate: t.dueDate, createdAt: t.createdAt, showName: t.show?.name ?? null })),
    tickets: tickets.flatMap((t): TurnTicket[] => {
      const state = turnFor(t, { id, role });
      return state ? [{ number: t.number, title: t.title, state }] : [];
    }),
  };
});

/** 只讀待辦與開發票，不碰財務（agent 的金鑰也走這裡）。failed：讀不到的來源，別讓 agent 把「讀不到」說成「沒事」。
 *  withPr：順便查開發中的票是不是已經合併（要問 GitHub，只有首頁和 agent 查詢用；導覽數字不需要）。 */
export async function loadTurnDetail(id: string, role: Role, { withPr = false } = {}): Promise<{ items: TurnItem[]; failed: string[] }> {
  const s = await sources(id, role);
  let tickets = s.tickets;
  if (withPr && tickets.some((t) => t.state === "develop")) {
    const prs = await mergedPrs().catch(() => new Map());
    tickets = tickets.map((t) => { const pr = t.state === "develop" ? prs.get(t.number) : undefined; return pr ? { ...t, state: "merged" as const, pr: pr.number } : t; });
  }
  return { items: turnItems({ today: todayInTaipei(), todos: s.todos, tickets }), failed: s.failed };
}

export const loadTurn = async (id: string, role: Role, o: { withPr?: boolean } = {}): Promise<TurnItem[]> => (await loadTurnDetail(id, role, o)).items;
