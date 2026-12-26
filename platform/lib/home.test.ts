import { test } from "node:test";
import assert from "node:assert/strict";
import { TURN_ROWS, turnItems, type TurnTodo } from "./home.ts";

const today = "2026-12-26";
const todo = (id: string, dueDate: string | null, createdAt = "2026-12-01"): TurnTodo => ({ id, title: `事 ${id}`, dueDate, createdAt, showName: null });

test("8 件：晚了的先、再來核准與開發票、最後照日期，沒日期的墊底", () => {
  const items = turnItems({
    today, todos: [todo("none", null), todo("d", "2027-01-04"), todo("a", "2026-12-26"), todo("late", "2026-12-21"), todo("c", "2027-01-03"), todo("b", "2026-12-30")],
    tickets: [{ number: 9, title: "票", state: "review" }], money: [{ showName: "示範", count: 8 }],
  });
  assert.equal(items.length, 8);
  assert.deepEqual(items.map((i) => i.key), ["todo-late", "money-示範", "ticket-9", "todo-a", "todo-b", "todo-c", "todo-d", "todo-none"]);
  assert.equal(items.slice(0, TURN_ROWS).at(-1)!.key, "todo-c");
  assert.deepEqual(items.filter((i) => i.kind === "todo" && i.overdue).map((i) => i.key), ["todo-late"]);
});

test("核准與開發票只有連結，沒有可以直接完成的 id", () => {
  const items = turnItems({ today, todos: [], tickets: [{ number: 12, title: "甲", state: "merged", pr: 30 }, { number: 3, title: "乙", state: "develop" }], money: [{ showName: null, count: 1 }] });
  assert.deepEqual(items.map((i) => i.kind !== "todo" && [i.href, i.action]), [["/finance/inbox", "去核准"], ["/tickets?t=3", "打開"], ["/tickets?t=12", "去交付"]]);
  assert.ok(items.every((i) => !("id" in i)));
  assert.match(items[2].source!, /PR #30/);
});

test("某個來源沒有資料時，其他照常；都沒有就是空的", () => {
  assert.equal(turnItems({ today, todos: [todo("a", null)], tickets: [], money: [] }).length, 1);
  assert.deepEqual(turnItems({ today, todos: [], tickets: [], money: [] }), []);
});
