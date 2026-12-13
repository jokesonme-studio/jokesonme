// 最後更新：2026-12-14 08:06（台北時間）
// 誰幫忙的：看笑小柏 worker（Antigravity）
// 修改摘要：同步 Idea 新增欄位（category、imageUrl、updatedAt）並補上非演出分類筆記網址測試。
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
  imageUrl: null,
  createdAt: "2026-12-01T02:00:00Z",
  updatedAt: "2026-12-01T02:00:00Z",
  archivedAt: null,
  source: null,
  ...o,
});

test("列表：摘要單行、分類來自演出類別、場次附名稱與日期", () => {
  assert.deepEqual(noteSummary(idea(), shows, name), {
    id: "i1", author: "柏文", createdAt: "2026-12-01T02:00:00Z", category: "看我笑話",
    show: { id: "s-nov", name: "第 2 季 11 月號", performanceDate: "2026-11-20" }, viaLine: false, excerpt: "開場改快問快答 第二行",
  });
});

test("單則：沒有演出是未分演出；從 LINE 來的用 LINE 發話時間", () => {
  const d = noteDetail(idea({ showId: null, source: { userId: "U_bw", sentAt: "2026-11-30T10:00:00Z" } }), shows, name, "http://x");
  assert.equal(d.category, "未分演出");
  assert.equal(d.show, null);
  assert.equal(d.viaLine, true);
  assert.equal(d.createdAt, "2026-11-30T10:00:00Z");
  assert.equal(d.text, "開場改快問快答\n第二行");
  assert.equal(d.url, "http://x/ideas");
});

test("網址：有演出就篩到那場、有非演出分類篩分類、封存的開已封存", () => {
  assert.equal(noteUrl("http://x", { showId: "s-nov", archivedAt: null }), "http://x/ideas?show=s-nov");
  assert.equal(noteUrl("http://x", { showId: null, category: "廠商資訊", archivedAt: null }), "http://x/ideas?cat=%E5%BB%A0%E5%95%86%E8%B3%87%E8%A8%8A");
  assert.equal(noteUrl("http://x", { showId: null, archivedAt: "2026-12-01T00:00:00Z" }), "http://x/ideas?v=archived");
  assert.equal(noteUrl("http://x", { showId: "s-nov", archivedAt: "2026-12-01T00:00:00Z" }), "http://x/ideas?v=archived&show=s-nov");
});
