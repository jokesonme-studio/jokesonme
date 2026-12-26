import { test } from "node:test";
import assert from "node:assert/strict";
import { moneyFormUrl, parseTodo, turnView, weekView } from "./ops.ts";
import { turnItems } from "../home.ts";

const O = "https://x.test";
const ctx = { me: "u1", people: [{ id: "u1", name: "傑哥" }, { id: "u2", name: "柏文" }], shows: [{ id: "s1", name: "12 月號" }] };

test("輪到我：待辦與開發票都在、順序不變，財務那幾列不給", () => {
  const items = turnItems({
    today: "2026-12-26",
    todos: [{ id: "t1", title: "寄合約", dueDate: "2026-12-20", createdAt: "2026-12-01", showName: "12 月號" }, { id: "t2", title: "訂便當", dueDate: null, createdAt: "2026-12-01", showName: null }],
    tickets: [{ number: 3, title: "修月曆", state: "review" }], money: [{ showName: "12 月號", count: 5 }],
  });
  assert.equal(items.filter((i) => i.kind === "money").length, 1);
  const v = turnView(items, O);
  assert.deepEqual(v.map((x) => x.title), ["寄合約", "J-3 修月曆", "訂便當"]);
  assert.ok(!JSON.stringify(v).includes("Oen"));
  assert.equal(v[0].kind === "todo" && v[0].overdue, true);
  assert.equal(v[1].url, `${O}/tickets?t=3`);
});

test("這七天：固定七天，沒事的日子是空清單", () => {
  const w = weekView(new Map([["2026-12-30", [{ kind: "video", date: "2026-12-30", time: null, title: "ep11", href: "/youtube-schedule" }]], ["2027-01-02", [{ kind: "video", date: "2027-01-02", time: null, title: "範圍外", href: "/" }]]]), "2026-12-26");
  assert.deepEqual(w.map((d) => d.items.length), [0, 0, 0, 0, 1, 0, 0]);
  assert.equal(w[6].date, "2027-01-01");
  assert.equal(w[4].items[0].kindLabel, "上片");
});

test("加待辦：預設給自己；可指定成員、演出與日期", () => {
  assert.deepEqual(parseTodo({ title: " 訂便當 " }, ctx), { ok: true, value: { title: "訂便當", dueDate: null, show: null, assignees: ["u1"] } });
  assert.deepEqual(parseTodo({ title: "寄合約", due_date: "2027-01-07", show: "12 月號", assignees: ["柏文", "柏文"] }, ctx),
    { ok: true, value: { title: "寄合約", dueDate: "2027-01-07", show: { id: "s1", name: "12 月號" }, assignees: ["u2"] } });
  assert.deepEqual(parseTodo({ title: "先放著", assignees: [] }, ctx), { ok: true, value: { title: "先放著", dueDate: null, show: null, assignees: [] } });
});

test("加待辦：看不懂就說哪裡不對，不自己猜", () => {
  const err = (b: Record<string, unknown>) => { const r = parseTodo(b, ctx); assert.equal(r.ok, false); return r.ok ? "" : r.error; };
  assert.match(err({}), /請填寫/);
  assert.match(err({ title: "字".repeat(201) }), /最多 200/);
  for (const d of ["1/7", "2027-02-30", "2027-13-01", 5]) assert.match(err({ title: "x", due_date: d }), /日期格式/);
  assert.match(err({ title: "x", show: "沒有這場" }), /找不到這場演出：沒有這場/);
  assert.match(err({ title: "x", assignees: ["路人"] }), /找不到這位成員：路人.*傑哥、柏文/);
  assert.match(err({ title: "x", assignees: "柏文" }), /清單/);
});

test("記帳只給網頁連結，文字有編碼", () => {
  assert.equal(moneyFormUrl(O, "明信片 324 元&x=1"), `${O}/home?capture=money&text=${encodeURIComponent("明信片 324 元&x=1")}`);
});
