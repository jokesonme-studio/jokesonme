import { test } from "node:test";
import assert from "node:assert/strict";
import { captureNext, guessKind, kindFor, parseAmount, tooLong } from "./capture.ts";

test("依內容猜類型（spec 範例表）", () => {
  for (const [text, kind] of [
    ["明信片 324 元", "money"], ["3/20 排練", "event"], ["記得訂便當", "todo"], ["八個人同時自我介紹", "note"],
    // 順序：收支 → 行程 → 待辦
    ["明天記得付 300 元", "money"], ["明天記得帶道具", "event"], ["確認 3月20日 的場地", "event"], ["2027/3/20 有空", "event"], ["$500", "money"], ["", "note"],
    // 不是日期、不是金額
    ["13/45 這個段子", "note"], ["第 3 季 12 月號", "note"], ["324 張明信片", "note"],
  ] as const) assert.equal(guessKind(text), kind, text);
});

test("手動選過就不跟著內容變", () => {
  assert.equal(kindFor("明信片 324 元", "note"), "note");
  assert.equal(kindFor("明信片 324 元", null), "money");
});

test("剛好一個金額才帶入", () => {
  for (const [text, amount] of [
    ["明信片 324 元", 324], ["明信片 3 張 324 元", 324], ["$1,200 便當", 1200], ["NT$500", 500], ["$324 元", 324],
    ["沒有金額", null], ["300 元加 200 元", null], ["$300 和 200 元", null], ["0 元", null], ["12.5 元", null], ["3 萬元", null], ["$3 萬", null],
  ] as const) assert.equal(parseAmount(text), amount, text);
});

test("太長的內容存之前就說，剛好等於上限可以存", () => {
  assert.equal(tooLong("note", "字".repeat(4000)), null);
  assert.match(tooLong("note", "字".repeat(4001))!, /4000/);
  assert.equal(tooLong("money", "字".repeat(200)), null);
  assert.match(tooLong("money", "字".repeat(201))!, /200/);
  assert.match(tooLong("todo", "字".repeat(201))!, /200/);
});

test("還沒登入時，記一筆連結的內容留到登入後；其他參數不帶、太長就只回原頁", () => {
  assert.equal(captureNext("/home", {}), "/home");
  assert.equal(captureNext("/home", { capture: "money", text: "a b", x: "1" }), "/home?capture=money&text=a+b");
  assert.equal(captureNext("/home", { capture: "note", text: "字".repeat(500) }), "/home");
});
