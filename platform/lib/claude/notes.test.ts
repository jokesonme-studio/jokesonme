// 最後更新：2026-12-14 16:30（台北時間）
// 誰幫忙的：看笑小柏 worker（Claude Opus 5.5）
// 修改摘要：新增 create_note 的 show／category 測試（看笑營運、自訂分類、互斥、不認得的分類）與自訂分類的摘要／網址。第三輪：分類改測演出筆記／看笑營運／未分類筆記、場次帶演出類別、網址改用 cat／show／archived=1。
import { test } from "node:test";
import assert from "node:assert/strict";
import { CREATE_NOTE_SHOW_AND_CATEGORY_ERROR, noteDetail, noteSummary, noteUrl, parseCreateNoteTarget } from "./notes.ts";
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

test("create_note：只帶 category＝看笑營運或自訂分類；都不帶或未分類筆記＝未分類", () => {
  const known = ["看笑營運", "募資"];
  assert.deepEqual(parseCreateNoteTarget({ category: "看笑營運" }, known), { ok: true, showInput: "", category: "看笑營運" });
  assert.deepEqual(parseCreateNoteTarget({ category: " 募資 " }, known), { ok: true, showInput: "", category: "募資" });
  assert.deepEqual(parseCreateNoteTarget({}, known), { ok: true, showInput: "", category: null });
  assert.deepEqual(parseCreateNoteTarget({ category: "未分類筆記" }, known), { ok: true, showInput: "", category: null });
  assert.deepEqual(parseCreateNoteTarget({ show: " 12 月號 " }, known), { ok: true, showInput: "12 月號", category: null });
  assert.deepEqual(parseCreateNoteTarget({ show: "12 月號", category: "未分類筆記" }, known), { ok: true, showInput: "12 月號", category: null });
});

test("create_note：show 和看笑營運（或自訂分類）同時帶、category＝演出筆記、不認得的分類都回 400 中文說明", () => {
  const known = ["看笑營運", "募資"];
  assert.deepEqual(parseCreateNoteTarget({ show: "12 月號", category: "看笑營運" }, known), { ok: false, error: CREATE_NOTE_SHOW_AND_CATEGORY_ERROR });
  assert.deepEqual(parseCreateNoteTarget({ show: "12 月號", category: "募資" }, known), { ok: false, error: CREATE_NOTE_SHOW_AND_CATEGORY_ERROR });
  const showCat = parseCreateNoteTarget({ category: "演出筆記" }, known);
  assert.equal(showCat.ok, false);
  assert.match(!showCat.ok ? showCat.error : "", /show/);
  const unknown = parseCreateNoteTarget({ category: "廠商" }, known);
  assert.deepEqual(unknown, { ok: false, error: "找不到分類「廠商」。分類只能是：演出筆記、看笑營運、募資、未分類筆記" });
  assert.equal(parseCreateNoteTarget({ category: 3 }, known).ok, false);
});

test("自訂分類的筆記：摘要分類是那個分類名稱，網址篩到那個分類", () => {
  const n = idea({ showId: null, category: "募資" });
  assert.equal(noteSummary(n, shows, name).category, "募資");
  assert.equal(noteUrl("http://x", n), `http://x/ideas?cat=${encodeURIComponent("募資")}`);
});
