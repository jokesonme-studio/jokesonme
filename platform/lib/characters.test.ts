import { test } from "node:test";
import assert from "node:assert/strict";
import { characterOf, moodOf } from "./characters.ts";
import { MEMBER_NAMES } from "./members.ts";

test("八位成員各有固定而且不重複的角色", () => {
  const all = MEMBER_NAMES.map((n) => characterOf(n));
  assert.equal(new Set(all.map((c) => c.shape)).size, 8);
  assert.ok(all.every((c) => c.shape !== "egg"));
  assert.deepEqual(characterOf("傑哥"), { shape: "jelly", tone: "orange" });
  assert.deepEqual(characterOf("竹節蟲"), { shape: "stick", tone: "indigo" });
});

test("沒有成員名稱或名稱對不到，用預設角色", () => {
  for (const n of [null, undefined, "", "開發成員", "constructor"]) assert.equal(characterOf(n).shape, "egg");
});

test("表情跟著狀態：逾期、進行中、全部完成、沒有東西", () => {
  assert.equal(moodOf({ overdue: 1, open: 3 }), "worry");
  assert.equal(moodOf({ open: 3, done: 2 }), "happy");
  assert.equal(moodOf({ open: 0, done: 4 }), "laugh");
  assert.equal(moodOf({ open: 0 }), "sleep");
});
