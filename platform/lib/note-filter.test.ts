// 最後更新：2026-12-14 08:15（台北時間）
// 誰幫忙的：看笑小柏 worker（Antigravity）
// 修改摘要：更新測試對齊「看笑營運」與「演出筆記」層次、補上「最近演出」三區排序、allShowOptions 與單行標題拆解驗證。
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  allShowOptions,
  EXTRA_NOTE_CATEGORIES,
  filterNotes,
  groupNotesByNearestShow,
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
  SHOW_NOTES_CATEGORY,
  sortNotes,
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
  { id: "O", showId: null, category: "看笑營運" as const },
];
const ids = (list: { id: string }[]) => list.map((n) => n.id);

test("分類：依演出類別，沒演出時支援看笑營運，其餘為未分演出", () => {
  assert.equal(noteCategory(NOV), "看我笑話");
  assert.equal(noteCategory(FIX), "現代問題維修中心");
  assert.equal(noteCategory(SPECIAL), "專場");
  assert.equal(noteCategory(null, "看笑營運"), "看笑營運");
  assert.equal(noteCategory(NOV, "看笑營運"), "看我笑話"); // 有演出以演出類別為準
  assert.equal(noteCategory(null), NO_SHOW);
  assert.deepEqual(EXTRA_NOTE_CATEGORIES, ["看笑營運"]);
  assert.deepEqual(NOTE_CATEGORIES, ["看我笑話", "現代問題維修中心", "專場", "看笑營運", "未分演出"]);
});

test("spec 篩選表：演出筆記、演出系列、單一場次、看笑營運、未分演出與沒篩", () => {
  assert.deepEqual(ids(filterNotes(notes, { kind: "shows" }, BY_ID)), ["A", "B"]);
  assert.deepEqual(ids(filterNotes(notes, { kind: "category", category: "看我笑話" }, BY_ID)), ["A"]);
  assert.deepEqual(ids(filterNotes(notes, { kind: "show", showId: "s-fix" }, BY_ID)), ["B"]);
  assert.deepEqual(ids(filterNotes(notes, { kind: "category", category: "看笑營運" }, BY_ID)), ["O"]);
  assert.deepEqual(ids(filterNotes(notes, { kind: "category", category: "未分演出" }, BY_ID)), ["C"]);
  assert.deepEqual(ids(filterNotes(notes, { kind: "category", category: "專場" }, BY_ID)), []);
  assert.deepEqual(ids(filterNotes(notes, null, BY_ID)), ["A", "B", "C", "O"]);
});

test("網址參數：show 優先、接受演出筆記與看笑營運、拒絕舊廠商資訊與亂寫", () => {
  assert.deepEqual(parseNoteFilter({ cat: "專場", show: "s-nov" }), { kind: "show", showId: "s-nov" });
  assert.deepEqual(parseNoteFilter({ cat: SHOW_NOTES_CATEGORY }), { kind: "shows" });
  assert.deepEqual(parseNoteFilter({ cat: "看笑營運" }), { kind: "category", category: "看笑營運" });
  assert.equal(parseNoteFilter({ cat: "廠商資訊" }), null);
  assert.equal(parseNoteFilter({ cat: "亂寫" }), null);
  assert.equal(parseNoteFilter({}), null);
  assert.equal(parseNoteFilter({ show: "  " }), null);
  assert.deepEqual(parseNoteFilter({ cat: ["看我笑話", "專場"] }), { kind: "category", category: "看我笑話" });
});

test("換場次後還留不留在清單：演出筆記留全部演出、單場只留那場、看笑營運回空陣列", () => {
  assert.equal(matchingShowIds(null, SHOWS), null);
  assert.deepEqual(matchingShowIds({ kind: "shows" }, SHOWS), ["s-nov", "s-fix", "s-sp"]);
  assert.deepEqual(matchingShowIds({ kind: "show", showId: "s-nov" }, SHOWS), ["s-nov"]);
  assert.deepEqual(matchingShowIds({ kind: "category", category: "專場" }, SHOWS), ["s-sp"]);
  assert.deepEqual(matchingShowIds({ kind: "category", category: "看笑營運" }, SHOWS), []);
  assert.deepEqual(matchingShowIds({ kind: "category", category: "未分演出" }, SHOWS), []);
  assert.equal(matchesNoteFilter("s-sp", { kind: "show", showId: "s-nov" }, BY_ID), false);
});

test("篩選選項：noteFilterOptions 含筆數；allShowOptions 列出全部演出並依最新往前排", () => {
  const list = [...notes, { id: "D", showId: "s-nov", category: null }];
  const o = noteFilterOptions(list, SHOWS);
  assert.deepEqual(o.categories, [
    { category: "看我笑話", count: 2 },
    { category: "現代問題維修中心", count: 1 },
    { category: "專場", count: 0 },
    { category: "看笑營運", count: 1 },
    { category: "未分演出", count: 1 },
  ]);
  // allShowOptions 包含 0 則的柏文專場，無日期排最後
  const all = allShowOptions(list, SHOWS);
  assert.deepEqual(all.map((s) => [s.name, s.count, s.category]), [
    ["現代問題維修中心 3", 1, "現代問題維修中心"],
    ["第 2 季 11 月號", 2, "看我笑話"],
    ["柏文專場", 0, "專場"],
  ]);
});

test("演出場次視窗：依類別固定順序分組、組內沿用日期排序", () => {
  const list = [...notes, { id: "D", showId: "s-nov" }, { id: "E", showId: "s-sp" }];
  const groups = groupShowOptions(noteFilterOptions(list, SHOWS).shows);
  assert.deepEqual(groups.map((g) => [g.category, g.count, g.shows.map((s) => s.id)]), [
    ["看我笑話", 2, ["s-nov"]],
    ["現代問題維修中心", 1, ["s-fix"]],
    ["專場", 1, ["s-sp"]],
  ]);
  const OCT = show("s-oct", "第 2 季 10 月號", { series: "看我笑話", performanceDate: "2026-10-16" });
  const two = groupShowOptions(noteFilterOptions([{ showId: "s-oct" }, { showId: "s-nov" }], [...SHOWS, OCT]).shows);
  assert.deepEqual(two.map((g) => g.shows.map((s) => s.id)), [["s-nov", "s-oct"]]);
});

test("篩選名稱：演出筆記、看笑營運、場次名與找不到時防呆名稱", () => {
  const names = new Map([["s-nov", "第 2 季 11 月號"]]);
  assert.equal(noteFilterLabel(null, names), null);
  assert.equal(noteFilterLabel({ kind: "shows" }, names), "演出筆記");
  assert.equal(noteFilterLabel({ kind: "category", category: "看笑營運" }, names), "看笑營運");
  assert.equal(noteFilterLabel({ kind: "show", showId: "s-nov" }, names), "第 2 季 11 月號");
  assert.equal(noteFilterLabel({ kind: "show", showId: "s-gone" }, names), "這場演出");
});

test("筆記頁網址：預設未關聯演出不帶 v、支援 all／archived／shows／cat／show／sort／q 且來回一致", () => {
  assert.equal(ideasHref(), "/ideas");
  assert.equal(ideasHref({ view: "inbox", filter: null }), "/ideas");
  assert.equal(ideasHref({ view: "all", sort: "nearest_show" }), "/ideas?v=all&sort=nearest_show");
  assert.equal(ideasHref({ filter: { kind: "shows" } }), "/ideas?cat=%E6%BC%94%E5%87%BA%E7%AD%86%E8%A8%98");
  assert.equal(ideasHref({ filter: { kind: "show", showId: "s-nov" } }), "/ideas?show=s-nov");
  assert.equal(ideasHref({ view: "archived", filter: { kind: "show", showId: "s-nov" } }), "/ideas?v=archived&show=s-nov");
  const href = ideasHref({ filter: { kind: "category", category: "看笑營運" }, sort: "nearest_show" });
  const sp = Object.fromEntries(new URL(href, "http://x").searchParams);
  assert.deepEqual(parseNoteFilter(sp), { kind: "category", category: "看笑營運" });
  assert.equal(parseNoteSort(sp.sort), "nearest_show");
});

test("排序：最近更新、建立時間新→舊、建立時間舊→新", () => {
  const items = [
    { id: "old-edited", createdAt: "2026-12-01T00:00:00Z", updatedAt: "2026-12-10T00:00:00Z" },
    { id: "newest", createdAt: "2026-12-08T00:00:00Z", updatedAt: "2026-12-08T00:00:00Z" },
    { id: "mid", createdAt: "2026-12-05T00:00:00Z", updatedAt: "2026-12-06T00:00:00Z" },
  ];
  assert.equal(parseNoteSort(undefined), "updated_desc");
  assert.equal(parseNoteSort("nearest_show"), "nearest_show");
  assert.equal(parseNoteSort("weird"), "updated_desc");
  assert.deepEqual(ids(sortNotes(items, "updated_desc")), ["old-edited", "newest", "mid"]);
  assert.deepEqual(ids(sortNotes(items, "created_desc")), ["newest", "mid", "old-edited"]);
  assert.deepEqual(ids(sortNotes(items, "created_asc")), ["old-edited", "mid", "newest"]);
});

test("最近演出三區排序：① 尚未演出由近到遠、② 已演完由近到遠、③ 未關聯最後，同場依最近更新", () => {
  const items = [
    { id: "un-old", showId: null, showDate: null, createdAt: "2026-12-01T00:00:00Z", updatedAt: "2026-12-01T00:00:00Z" },
    { id: "un-new", showId: null, showDate: null, createdAt: "2026-12-02T00:00:00Z", updatedAt: "2026-12-13T00:00:00Z" },
    { id: "up-far", showId: "s-mar", showDate: "2027-03-14", createdAt: "2026-12-10T00:00:00Z", updatedAt: "2026-12-10T00:00:00Z" },
    { id: "up-near-old", showId: "s-dec", showDate: "2026-12-20", createdAt: "2026-12-08T00:00:00Z", updatedAt: "2026-12-09T00:00:00Z" },
    { id: "up-near-new", showId: "s-dec", showDate: "2026-12-20", createdAt: "2026-12-07T00:00:00Z", updatedAt: "2026-12-12T00:00:00Z" },
    { id: "up-today", showId: "s-today", showDate: "2026-12-14", createdAt: "2026-12-01T00:00:00Z", updatedAt: "2026-12-01T00:00:00Z" },
    { id: "past-far", showId: "s-oct", showDate: "2026-10-16", createdAt: "2026-10-01T00:00:00Z", updatedAt: "2026-10-01T00:00:00Z" },
    { id: "past-recent", showId: "s-nov", showDate: "2026-11-22", createdAt: "2026-11-01T00:00:00Z", updatedAt: "2026-11-01T00:00:00Z" },
    { id: "past-nodate", showId: "s-nd", showDate: null, createdAt: "2026-12-01T00:00:00Z", updatedAt: "2026-12-01T00:00:00Z" },
  ];
  const sections = groupNotesByNearestShow(items, "2026-12-14");
  assert.deepEqual(
    sections.map((s) => [s.key, s.title, ids(s.notes)]),
    [
      ["upcoming", "尚未演出", ["up-today", "up-near-new", "up-near-old", "up-far"]],
      ["past", "已演完", ["past-recent", "past-far", "past-nodate"]],
      ["unassigned", "未關聯演出", ["un-new", "un-old"]],
    ],
  );
  // 若只篩某一場，只輸出有資料的區塊
  const single = groupNotesByNearestShow([items[3], items[4]], "2026-12-14");
  assert.deepEqual(single.map((s) => [s.key, ids(s.notes)]), [["upcoming", ["up-near-new", "up-near-old"]]]);
});

test("搜尋：多關鍵字不分大小寫、空白不濾", () => {
  assert.equal(matchesNoteQuery("# 音響合作\n報價 $14,000 Wireless", ""), true);
  assert.equal(matchesNoteQuery("# 音響合作\n報價 $14,000 Wireless", "音響 wireless"), true);
  assert.equal(matchesNoteQuery("# 音響合作\n報價 $14,000", "音響 燈光"), false);
});

test("Keep 卡片預覽：拆出標題與清理內文、單行短筆記視為粗體標題、不擷取圖片", () => {
  assert.deepEqual(parseNoteCard("# 音響合作\n- **阿宏** 0912\n- 報價 14000"), {
    title: "音響合作",
    body: "- 阿宏 0912\n- 報價 14000",
  });
  assert.deepEqual(parseNoteCard("還沒想好放哪場：家族群組長輩圖"), {
    title: "還沒想好放哪場：家族群組長輩圖",
    body: "",
  });
  assert.deepEqual(parseNoteCard("短標題\n第二行說明"), {
    title: "短標題",
    body: "第二行說明",
  });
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
