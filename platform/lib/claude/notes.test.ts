// 最後更新：2026-12-14 08:58（台北時間）
// 誰幫忙的：OpenBot／Claude Opus 5.5
// 修改摘要：第三輪：分類改測演出筆記／看笑營運／未分類筆記、場次帶演出類別、網址改用 cat／show／archived=1。
import { test } from "node:test";
import assert from "node:assert/strict";
import { noteDetail, noteSummary, noteUrl } from "./notes.ts";
import type { Idea } from "../ideas.ts";

const NOV = { id: "s-nov", name: "第 2 季 11 月號", type: "monthly" as const, series: null, performanceDate: "2026-11-20" };
const shows = new Map([[NOV.id, NOV]]);
const name = (id: string | null) => (id === "U_bw" ? "柏文" : "成員");
const idea = (o: Partial<Idea> = {}): Idea => ({
  id: "i1",
  text: "開場改快問快答\n第二行",
  authorUserId: "U_bw",
  showId: "s-nov",
  category: null,
  createdAt: "2026-12-01T02:00:00Z",
  updatedAt: "2026-12-01T02:00:00Z",
  archivedAt: null,
  source: null,
  ...o,
});

test("列表：摘要單行、有演出是演出筆記、場次附名稱、日期與演出類別", () => {
  assert.deepEqual(noteSummary(idea(), shows, name), {
    id: "i1", author: "柏文", createdAt: "2026-12-01T02:00:00Z", category: "演出筆記",
    show: { id: "s-nov", name: "第 2 季 11 月號", performanceDate: "2026-11-20", series: "看我笑話" }, viaLine: false, excerpt: "開場改快問快答 第二行",
  });
});

test("單則：沒有演出（LINE /筆記 存進來的）是未分類筆記；從 LINE 來的用 LINE 發話時間", () => {
  const d = noteDetail(idea({ showId: null, source: { userId: "U_bw", sentAt: "2026-11-30T10:00:00Z" } }), shows, name, "http://x");
  assert.equal(d.category, "未分類筆記");
  assert.equal(d.show, null);
  assert.equal(d.viaLine, true);
  assert.equal(d.createdAt, "2026-11-30T10:00:00Z");
  assert.equal(d.text, "開場改快問快答\n第二行");
  assert.equal(d.url, `http://x/ideas?cat=${encodeURIComponent("未分類筆記")}`);
  assert.equal(noteSummary(idea({ showId: null, category: "看笑營運" }), shows, name).category, "看笑營運");
});

test("網址：有演出就篩到那場、沒演出篩它的分類、封存的加 archived=1", () => {
  assert.equal(noteUrl("http://x", { showId: "s-nov", archivedAt: null }), "http://x/ideas?show=s-nov");
  assert.equal(noteUrl("http://x", { showId: null, category: "看笑營運", archivedAt: null }), "http://x/ideas?cat=%E7%9C%8B%E7%AC%91%E7%87%9F%E9%81%8B");
  assert.equal(noteUrl("http://x", { showId: null, archivedAt: null }), `http://x/ideas?cat=${encodeURIComponent("未分類筆記")}`);
  assert.equal(noteUrl("http://x", { showId: null, archivedAt: "2026-12-01T00:00:00Z" }), `http://x/ideas?cat=${encodeURIComponent("未分類筆記")}&archived=1`);
  assert.equal(noteUrl("http://x", { showId: "s-nov", archivedAt: "2026-12-01T00:00:00Z" }), "http://x/ideas?show=s-nov&archived=1");
});
