import { test } from "node:test";
import assert from "node:assert/strict";
import { buildDays, importantDates } from "./days.ts";
import { withUploads } from "./uploads.ts";

test("1/27 有上片、3/17 缺片不出現，範圍外不加", () => {
  const days = withUploads(new Map(), "2027-01-01", "2027-03-31");
  assert.match(days.get("2027-01-27")![0].title, /《看我訪談》/);
  assert.equal(days.get("2027-01-27")![0].kind, "video");
  assert.equal(days.has("2027-03-17"), false);
  assert.ok(days.has("2027-03-24"));
  assert.equal(days.has("2026-12-30"), false);
});

test("接在當天的演出與行程後面，原本的資料不變（LINE 摘要讀的是原本那份）", () => {
  const base = buildDays("2027-01-01", "2027-01-31", [], [{ id: "e", date: "2027-01-27", time: "19:00", title: "開會" }], []);
  const merged = withUploads(base, "2027-01-01", "2027-01-31");
  assert.deepEqual(merged.get("2027-01-27")!.map((i) => i.kind), ["event", "video"]);
  assert.deepEqual(importantDates(base).map((i) => i.title), ["開會"]);
});
