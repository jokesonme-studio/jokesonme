// 最後更新：2026-12-14 08:05（台北時間）
// 誰幫忙的：看笑小柏 worker（Antigravity）
// 修改摘要：擴充非演出分類（廠商資訊／看我笑話營運）、排序、搜尋、Keep 卡片拆標題與縮圖擷取、以及網址組裝測試。
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  EXTRA_NOTE_CATEGORIES,
  filterNotes,
  groupShowOptions,
  ideasHref,
  matchesNoteFilter,
  matchesNoteQuery,
  matchingShowIds,
  NO_SHOW,
  NOTE_CATEGORIES,
  noteCategory,
  noteExcerpt,
  noteFilterLabel,
  noteFilterOptions,
  parseNoteCard,
  parseNoteFilter,
  parseNoteSort,
  resolveShow,
  sortNotes,
  validateNoteImageUrl,
  validateNoteText,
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
  { id: "A", showId: "s-nov", category: null },
  { id: "B", showId: "s-fix", category: null },
  { id: "C", showId: null, category: null },
  { id: "V", showId: null, category: "廠商資訊" as const },
  { id: "O", showId: null, category: "看我笑話營運" as const },
];
const ids = (list: { id: string }[]) => list.map((n) => n.id);

test("分類：依演出類別，沒演出時支援廠商資訊／看我笑話營運，其餘為未分演出", () => {
  assert.equal(noteCategory(NOV), "看我笑話");
  assert.equal(noteCategory(FIX), "現代問題維修中心");
  assert.equal(noteCategory(SPECIAL), "專場");
  assert.equal(noteCategory(null, "廠商資訊"), "廠商資訊");
  assert.equal(noteCategory(null, "看我笑話營運"), "看我笑話營運");
  assert.equal(noteCategory(NOV, "廠商資訊"), "看我笑話"); // 有演出以演出類別為準
  assert.equal(noteCategory(null), NO_SHOW);
  assert.deepEqual(EXTRA_NOTE_CATEGORIES, ["廠商資訊", "看我笑話營運"]);
  assert.deepEqual(NOTE_CATEGORIES, ["看我笑話", "現代問題維修中心", "專場", "廠商資訊", "看我笑話營運", "未分演出"]);
});

test("spec 篩選表：演出分類、單一場次、非演出分類、未分演出與沒篩", () => {
  assert.deepEqual(ids(filterNotes(notes, { kind: "category", category: "看我笑話" }, BY_ID)), ["A"]);
  assert.deepEqual(ids(filterNotes(notes, { kind: "show", showId: "s-fix" }, BY_ID)), ["B"]);
  assert.deepEqual(ids(filterNotes(notes, { kind: "category", category: "廠商資訊" }, BY_ID)), ["V"]);
  assert.deepEqual(ids(filterNotes(notes, { kind: "category", category: "看我笑話營運" }, BY_ID)), ["O"]);
  assert.deepEqual(ids(filterNotes(notes, { kind: "category", category: "未分演出" }, BY_ID)), ["C"]);
  assert.deepEqual(ids(filterNotes(notes, { kind: "category", category: "專場" }, BY_ID)), []);
  assert.deepEqual(ids(filterNotes(notes, null, BY_ID)), ["A", "B", "C", "V", "O"]);
});

test("網址參數：show 優先、接受廠商資訊／看我笑話營運、不認得的分類當沒篩", () => {
  assert.deepEqual(parseNoteFilter({ cat: "專場", show: "s-nov" }), { kind: "show", showId: "s-nov" });
  assert.deepEqual(parseNoteFilter({ cat: "專場" }), { kind: "category", category: "專場" });
  assert.deepEqual(parseNoteFilter({ cat: "廠商資訊" }), { kind: "category", category: "廠商資訊" });
  assert.deepEqual(parseNoteFilter({ cat: "看我笑話營運" }), { kind: "category", category: "看我笑話營運" });
  assert.equal(parseNoteFilter({ cat: "亂寫" }), null);
  assert.equal(parseNoteFilter({}), null);
  assert.equal(parseNoteFilter({ show: "  " }), null);
  assert.deepEqual(parseNoteFilter({ cat: ["看我笑話", "專場"] }), { kind: "category", category: "看我笑話" });
});

test("換場次後還留不留在清單：篩某場只留那場、篩分類留同類別的演出、非演出分類回空陣列", () => {
  assert.equal(matchingShowIds(null, SHOWS), null);
  assert.deepEqual(matchingShowIds({ kind: "show", showId: "s-nov" }, SHOWS), ["s-nov"]);
  assert.deepEqual(matchingShowIds({ kind: "category", category: "專場" }, SHOWS), ["s-sp"]);
  assert.deepEqual(matchingShowIds({ kind: "category", category: "廠商資訊" }, SHOWS), []);
  assert.deepEqual(matchingShowIds({ kind: "category", category: "未分演出" }, SHOWS), []);
  assert.equal(matchesNoteFilter("s-sp", { kind: "show", showId: "s-nov" }, BY_ID), false);
});

test("篩選選項：分類固定順序含 0 則與非演出分類、只列有筆記的演出，依日期新到舊", () => {
  const list = [...notes, { id: "D", showId: "s-nov", category: null }, { id: "E", showId: "s-sp", category: null }];
  const o = noteFilterOptions(list, SHOWS);
  assert.deepEqual(o.categories, [
    { category: "看我笑話", count: 2 },
    { category: "現代問題維修中心", count: 1 },
    { category: "專場", count: 1 },
    { category: "廠商資訊", count: 1 },
    { category: "看我笑話營運", count: 1 },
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
  assert.deepEqual(groupShowOptions(noteFilterOptions([{ showId: null }], SHOWS).shows), []);
  const OCT = show("s-oct", "第 2 季 10 月號", { series: "看我笑話", performanceDate: "2026-10-16" });
  const two = groupShowOptions(noteFilterOptions([{ showId: "s-oct" }, { showId: "s-nov" }], [...SHOWS, OCT]).shows);
  assert.deepEqual(two.map((g) => g.shows.map((s) => s.id)), [["s-nov", "s-oct"]]);
});

test("篩選名稱：分類用分類名、場次用演出名、找不到用「這場演出」", () => {
  const names = new Map([["s-nov", "第 2 季 11 月號"]]);
  assert.equal(noteFilterLabel(null, names), null);
  assert.equal(noteFilterLabel({ kind: "category", category: "廠商資訊" }, names), "廠商資訊");
  assert.equal(noteFilterLabel({ kind: "show", showId: "s-nov" }, names), "第 2 季 11 月號");
  assert.equal(noteFilterLabel({ kind: "show", showId: "s-gone" }, names), "這場演出");
});

test("筆記頁網址：預設未關聯演出不帶 v、支援 all／archived／show／cat／sort／q 且來回一致", () => {
  assert.equal(ideasHref(), "/ideas");
  assert.equal(ideasHref({ view: "inbox", filter: null }), "/ideas");
  assert.equal(ideasHref({ view: "all", filter: null }), "/ideas?v=all");
  assert.equal(ideasHref({ filter: { kind: "show", showId: "s-nov" } }), "/ideas?show=s-nov");
  assert.equal(ideasHref({ view: "archived", filter: { kind: "show", showId: "s-nov" } }), "/ideas?v=archived&show=s-nov");
  assert.equal(ideasHref({ sort: "created_asc", q: "廠商" }), "/ideas?sort=created_asc&q=%E5%BB%A0%E5%95%86");
  const href = ideasHref({ filter: { kind: "category", category: "廠商資訊" }, sort: "created_desc" });
  const sp = Object.fromEntries(new URL(href, "http://x").searchParams);
  assert.deepEqual(parseNoteFilter(sp), { kind: "category", category: "廠商資訊" });
  assert.equal(parseNoteSort(sp.sort), "created_desc");
});

test("排序：最近更新、建立時間新→舊、建立時間舊→新", () => {
  const items = [
    { id: "old-edited", createdAt: "2026-12-01T00:00:00Z", updatedAt: "2026-12-10T00:00:00Z" },
    { id: "newest", createdAt: "2026-12-08T00:00:00Z", updatedAt: "2026-12-08T00:00:00Z" },
    { id: "mid", createdAt: "2026-12-05T00:00:00Z", updatedAt: "2026-12-06T00:00:00Z" },
  ];
  assert.equal(parseNoteSort(undefined), "updated_desc");
  assert.equal(parseNoteSort("weird"), "updated_desc");
  assert.deepEqual(ids(sortNotes(items, "updated_desc")), ["old-edited", "newest", "mid"]);
  assert.deepEqual(ids(sortNotes(items, "created_desc")), ["newest", "mid", "old-edited"]);
  assert.deepEqual(ids(sortNotes(items, "created_asc")), ["old-edited", "mid", "newest"]);
});

test("搜尋：多關鍵字不分大小寫、空白不濾", () => {
  assert.equal(matchesNoteQuery("# 音響廠商\n報價 $14,000 Wireless", ""), true);
  assert.equal(matchesNoteQuery("# 音響廠商\n報價 $14,000 Wireless", "音響 wireless"), true);
  assert.equal(matchesNoteQuery("# 音響廠商\n報價 $14,000", "音響 燈光"), false);
});

test("Keep 卡片預覽：拆出標題、清理內文與縮圖，忽略不安全圖片網址", () => {
  assert.deepEqual(parseNoteCard("# 音響廠商\n- **阿宏** 0912\n- 報價 14000", "/love-improv/profiles/thumbs/柏文.jpg"), {
    title: "音響廠商",
    body: "- 阿宏 0912\n- 報價 14000",
    thumbnail: "/love-improv/profiles/thumbs/柏文.jpg",
  });
  assert.deepEqual(parseNoteCard("短標題\n![場地](https://example.com/a.jpg)\n第二行說明"), {
    title: "短標題",
    body: "第二行說明",
    thumbnail: "https://example.com/a.jpg",
  });
  assert.deepEqual(parseNoteCard("單行靈感不重複標題", "javascript:alert(1)"), {
    title: null,
    body: "單行靈感不重複標題",
    thumbnail: null,
  });
});

test("縮圖網址驗證：允許空白、http(s) 與站內路徑，擋下不安全協定", () => {
  assert.deepEqual(validateNoteImageUrl(""), { ok: true, value: null });
  assert.deepEqual(validateNoteImageUrl("https://a.tw/1.png"), { ok: true, value: "https://a.tw/1.png" });
  assert.deepEqual(validateNoteImageUrl("/img/a.jpg"), { ok: true, value: "/img/a.jpg" });
  assert.equal(validateNoteImageUrl("javascript:alert(1)").ok, false);
  assert.equal(validateNoteImageUrl("//evil.com/a.png").ok, false);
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
