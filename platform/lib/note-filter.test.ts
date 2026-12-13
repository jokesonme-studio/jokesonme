// 最後更新：2026-12-13 16:30（台北時間）
// 誰幫忙的：Claude Code（Claude Opus 5.5）
// 修改摘要：新增「演出場次」視窗的測試：場次依類別分組、篩選名稱、筆記頁網址與 parseNoteFilter 來回一致。
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  filterNotes, groupShowOptions, ideasHref, matchesNoteFilter, matchingShowIds, NO_SHOW, NOTE_CATEGORIES, noteCategory, noteExcerpt,
  noteFilterLabel, noteFilterOptions, parseNoteFilter, resolveShow, validateNoteText,
} from "./note-filter.ts";
import type { Show } from "./shows.ts";

const show = (id: string, name: string, o: Partial<Show> = {}): Show => ({
  id, name, type: "monthly", kind: "performance", series: null, performanceDate: null, status: "active", defaultExcludedMembers: null, ...o,
});
const NOV = show("s-nov", "第 2 季 11 月號", { series: "看我笑話", performanceDate: "2026-11-20" });
const FIX = show("s-fix", "現代問題維修中心 3", { type: "other", performanceDate: "2026-12-05" }); // 沒設類別 → 依名稱推測
const SPECIAL = show("s-sp", "柏文專場", { type: "special" });
const SHOWS = [NOV, FIX, SPECIAL];
const BY_ID = new Map(SHOWS.map((s) => [s.id, s]));
const notes = [
  { id: "A", showId: "s-nov" },
  { id: "B", showId: "s-fix" },
  { id: "C", showId: null },
];
const ids = (list: { id: string }[]) => list.map((n) => n.id);

test("分類：依演出類別，沒設類別用推測，沒有演出是未分演出", () => {
  assert.equal(noteCategory(NOV), "看我笑話");
  assert.equal(noteCategory(FIX), "現代問題維修中心");
  assert.equal(noteCategory(SPECIAL), "專場");
  assert.equal(noteCategory(null), NO_SHOW);
  assert.deepEqual(NOTE_CATEGORIES, ["看我笑話", "現代問題維修中心", "專場", "未分演出"]);
});

test("spec 篩選表：看我笑話→A、維修中心那場→B、沒篩→A B C", () => {
  assert.deepEqual(ids(filterNotes(notes, { kind: "category", category: "看我笑話" }, BY_ID)), ["A"]);
  assert.deepEqual(ids(filterNotes(notes, { kind: "show", showId: "s-fix" }, BY_ID)), ["B"]);
  assert.deepEqual(ids(filterNotes(notes, null, BY_ID)), ["A", "B", "C"]);
  assert.deepEqual(ids(filterNotes(notes, { kind: "category", category: "未分演出" }, BY_ID)), ["C"]);
  assert.deepEqual(ids(filterNotes(notes, { kind: "category", category: "專場" }, BY_ID)), []);
});

test("網址參數：show 優先、不認得的分類當沒篩、陣列取第一個", () => {
  assert.deepEqual(parseNoteFilter({ cat: "專場", show: "s-nov" }), { kind: "show", showId: "s-nov" });
  assert.deepEqual(parseNoteFilter({ cat: "專場" }), { kind: "category", category: "專場" });
  assert.equal(parseNoteFilter({ cat: "亂寫" }), null);
  assert.equal(parseNoteFilter({}), null);
  assert.equal(parseNoteFilter({ show: "  " }), null);
  assert.deepEqual(parseNoteFilter({ cat: ["看我笑話", "專場"] }), { kind: "category", category: "看我笑話" });
});

test("換場次後還留不留在清單：篩某場只留那場、篩分類留同類別的演出", () => {
  assert.equal(matchingShowIds(null, SHOWS), null);
  assert.deepEqual(matchingShowIds({ kind: "show", showId: "s-nov" }, SHOWS), ["s-nov"]);
  assert.deepEqual(matchingShowIds({ kind: "category", category: "專場" }, SHOWS), ["s-sp"]);
  assert.deepEqual(matchingShowIds({ kind: "category", category: "未分演出" }, SHOWS), []);
  assert.equal(matchesNoteFilter("s-sp", { kind: "show", showId: "s-nov" }, BY_ID), false);
});

test("篩選選項：分類固定順序含 0 則、只列有筆記的演出，依日期新到舊、沒日期排最後", () => {
  const list = [...notes, { id: "D", showId: "s-nov" }, { id: "E", showId: "s-sp" }];
  const o = noteFilterOptions(list, SHOWS);
  assert.deepEqual(o.categories, [
    { category: "看我笑話", count: 2 },
    { category: "現代問題維修中心", count: 1 },
    { category: "專場", count: 1 },
    { category: "未分演出", count: 1 },
  ]);
  assert.deepEqual(o.shows.map((s) => [s.name, s.count, s.category]), [
    ["現代問題維修中心 3", 1, "現代問題維修中心"],
    ["第 2 季 11 月號", 2, "看我笑話"],
    ["柏文專場", 1, "專場"],
  ]);
  assert.deepEqual(noteFilterOptions([{ showId: null }], SHOWS).shows, []);
});

test("演出場次視窗：依類別固定順序分組、只留有筆記的類別、組內沿用日期排序", () => {
  const list = [...notes, { id: "D", showId: "s-nov" }, { id: "E", showId: "s-sp" }];
  const groups = groupShowOptions(noteFilterOptions(list, SHOWS).shows);
  assert.deepEqual(groups.map((g) => [g.category, g.count, g.shows.map((s) => s.id)]), [
    ["看我笑話", 2, ["s-nov"]],
    ["現代問題維修中心", 1, ["s-fix"]],
    ["專場", 1, ["s-sp"]],
  ]);
  // 只有未分演出的筆記 → 沒有任何組
  assert.deepEqual(groupShowOptions(noteFilterOptions([{ showId: null }], SHOWS).shows), []);
  // 同類別兩場：新到舊
  const OCT = show("s-oct", "第 2 季 10 月號", { series: "看我笑話", performanceDate: "2026-10-16" });
  const two = groupShowOptions(noteFilterOptions([{ showId: "s-oct" }, { showId: "s-nov" }], [...SHOWS, OCT]).shows);
  assert.deepEqual(two.map((g) => g.shows.map((s) => s.id)), [["s-nov", "s-oct"]]);
});

test("篩選名稱：分類用分類名、場次用演出名、找不到用「這場演出」", () => {
  const names = new Map([["s-nov", "第 2 季 11 月號"]]);
  assert.equal(noteFilterLabel(null, names), null);
  assert.equal(noteFilterLabel({ kind: "category", category: "專場" }, names), "專場");
  assert.equal(noteFilterLabel({ kind: "show", showId: "s-nov" }, names), "第 2 季 11 月號");
  assert.equal(noteFilterLabel({ kind: "show", showId: "s-gone" }, names), "這場演出");
});

test("筆記頁網址：分頁、篩選、開視窗，且 parseNoteFilter 讀得回來", () => {
  assert.equal(ideasHref(), "/ideas");
  assert.equal(ideasHref({ view: "all", filter: null }), "/ideas");
  assert.equal(ideasHref({ view: "inbox", pick: true }), "/ideas?v=inbox&pick=shows");
  assert.equal(ideasHref({ filter: { kind: "show", showId: "s-nov" } }), "/ideas?show=s-nov");
  assert.equal(ideasHref({ view: "archived", filter: { kind: "show", showId: "s-nov" }, pick: true }), "/ideas?v=archived&show=s-nov&pick=shows");
  const href = ideasHref({ filter: { kind: "category", category: "現代問題維修中心" } });
  const sp = Object.fromEntries(new URL(href, "http://x").searchParams);
  assert.deepEqual(parseNoteFilter(sp), { kind: "category", category: "現代問題維修中心" });
});

test("用 id 或完整名稱找演出", () => {
  assert.equal(resolveShow(SHOWS, "s-fix"), FIX);
  assert.equal(resolveShow(SHOWS, " 第 2 季 11 月號 "), NOV);
  assert.equal(resolveShow(SHOWS, "第 2 季"), null);
  assert.equal(resolveShow(SHOWS, ""), null);
});

test("spec 新增表：空白擋下、4000 字可以、4001 字擋下、前後空白去掉", () => {
  assert.deepEqual(validateNoteText("   "), { ok: false, error: "請填寫筆記內容" });
  assert.deepEqual(validateNoteText(undefined), { ok: false, error: "請填寫筆記內容" });
  assert.deepEqual(validateNoteText("  讓觀眾投票決定結局\n"), { ok: true, value: "讓觀眾投票決定結局" });
  assert.equal(validateNoteText("笑".repeat(4000)).ok, true);
  assert.deepEqual(validateNoteText("笑".repeat(4001)), { ok: false, error: "筆記內容最多 4000 字" });
});

test("摘要：換行壓成空白、超過長度加…", () => {
  assert.equal(noteExcerpt("# 開場\n\n- 快問快答"), "# 開場 - 快問快答");
  assert.equal(noteExcerpt("一二三四五", 3), "一二三…");
  assert.equal(noteExcerpt("一二三", 3), "一二三");
});
