// 最後更新：2026-12-14 10:10（台北時間）
// 誰幫忙的：OpenBot／Claude Opus 5.5
// 修改摘要：第八輪：詳情長標題改測完整首行且內文不重複；補相對時間、搜尋命中標示／前後文、場次短名標籤測試。第六輪：補詳情視窗標題／內容拆法測試。第五輪：演出清單測試改成「即將演出＋今年／其他年份收彈窗」與搜尋。第四輪：預設排序改回最近更新，補演出清單分組（即將演出＋年份＋搜尋）與三場快捷演出測試。第三輪：測試改成三分類（演出筆記／看笑營運／未分類筆記）、舊參數相容導向、最近演出三區（尚未演出→其他筆記→已演完）依場次分組。
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  EXTRA_NOTE_CATEGORIES,
  filterNotes,
  groupNotesByNearestShow,
  ideasHref,
  matchesNoteFilter,
  matchesNoteQuery,
  normalizeIdeasParams,
  NOTE_CATEGORIES,
  noteCategory,
  noteExcerpt,
  noteFilterLabel,
  noteFilterOptions,
  parseCategoryInput,
  parseNoteCard,
  matchesShowQuery,
  noteDetailParts,
  relativeTime,
  highlightSegments,
  noteHitSnippet,
  showTagLabel,
  splitShowPicker,
  quickUpcomingShows,
  shortShowName,
  parseNoteFilter,
  parseNoteSort,
  resolveShow,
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

test("分類只有三個：有演出＝演出筆記、沒演出標看笑營運＝看笑營運、其餘＝未分類筆記", () => {
  assert.deepEqual(NOTE_CATEGORIES, ["演出筆記", "看笑營運", "未分類筆記"]);
  assert.deepEqual(EXTRA_NOTE_CATEGORIES, ["看笑營運"]);
  assert.equal(noteCategory(NOV), "演出筆記");
  assert.equal(noteCategory("s-sp"), "演出筆記");
  assert.equal(noteCategory(NOV, "看笑營運"), "演出筆記"); // 有演出以演出為準
  assert.equal(noteCategory(null, "看笑營運"), "看笑營運");
  assert.equal(noteCategory(null), "未分類筆記");
  assert.equal(noteCategory(null, "廠商資訊"), "未分類筆記");
});

test("篩選：演出筆記、單一場次、看笑營運、未分類筆記、API 舊的演出類別與沒篩", () => {
  assert.deepEqual(ids(filterNotes(notes, { kind: "category", category: "演出筆記" }, BY_ID)), ["A", "B"]);
  assert.deepEqual(ids(filterNotes(notes, { kind: "show", showId: "s-fix" }, BY_ID)), ["B"]);
  assert.deepEqual(ids(filterNotes(notes, { kind: "category", category: "看笑營運" }, BY_ID)), ["O"]);
  assert.deepEqual(ids(filterNotes(notes, { kind: "category", category: "未分類筆記" }, BY_ID)), ["C"]);
  assert.deepEqual(ids(filterNotes(notes, { kind: "series", series: "看我笑話" }, BY_ID)), ["A"]);
  assert.deepEqual(ids(filterNotes(notes, { kind: "series", series: "專場" }, BY_ID)), []);
  assert.deepEqual(ids(filterNotes(notes, null, BY_ID)), ["A", "B", "C", "O"]);
  assert.equal(matchesNoteFilter({ showId: "s-sp" }, { kind: "show", showId: "s-nov" }, BY_ID), false);
});

test("分類文字：新值與舊值（未分演出、其他、其他筆記、演出類別）", () => {
  assert.deepEqual(parseCategoryInput("演出筆記"), { filter: { kind: "category", category: "演出筆記" }, legacy: false });
  assert.deepEqual(parseCategoryInput("未分類筆記"), { filter: { kind: "category", category: "未分類筆記" }, legacy: false });
  assert.deepEqual(parseCategoryInput("其他"), { filter: { kind: "category", category: "未分類筆記" }, legacy: true });
  assert.deepEqual(parseCategoryInput("其他筆記"), { filter: { kind: "category", category: "未分類筆記" }, legacy: true });
  assert.deepEqual(parseCategoryInput("未分演出"), { filter: { kind: "category", category: "未分類筆記" }, legacy: true });
  assert.deepEqual(parseCategoryInput("專場"), { filter: { kind: "series", series: "專場" }, legacy: true });
  assert.equal(parseCategoryInput("廠商資訊"), null);
  assert.equal(parseCategoryInput("  "), null);
});

test("網頁網址參數：show 優先、舊的演出類別在網頁當演出筆記、亂寫當沒篩", () => {
  assert.deepEqual(parseNoteFilter({ cat: "專場", show: "s-nov" }), { kind: "show", showId: "s-nov" });
  assert.deepEqual(parseNoteFilter({ cat: "演出筆記" }), { kind: "category", category: "演出筆記" });
  assert.deepEqual(parseNoteFilter({ cat: "看我笑話" }), { kind: "category", category: "演出筆記" });
  assert.deepEqual(parseNoteFilter({ cat: "未分演出" }), { kind: "category", category: "未分類筆記" });
  assert.deepEqual(parseNoteFilter({ cat: "看笑營運" }), { kind: "category", category: "看笑營運" });
  assert.equal(parseNoteFilter({ cat: "亂寫" }), null);
  assert.equal(parseNoteFilter({}), null);
  assert.equal(parseNoteFilter({ show: "  " }), null);
  assert.deepEqual(parseNoteFilter({ cat: ["其他", "專場"] }), { kind: "category", category: "未分類筆記" });
});

test("篩選清單選項：三分類固定順序含 0 則、只列有筆記的場次且最新場次在前", () => {
  const list = [...notes, { id: "D", showId: "s-nov", category: null }, { id: "X", showId: "s-gone", category: null }];
  const o = noteFilterOptions(list, SHOWS);
  assert.deepEqual(o.categories, [
    { category: "演出筆記", count: 4 },
    { category: "看笑營運", count: 1 },
    { category: "未分類筆記", count: 1 },
  ]);
  assert.deepEqual(o.shows.map((s) => [s.name, s.count, s.series]), [
    ["現代問題維修中心 3", 1, "現代問題維修中心"],
    ["第 2 季 11 月號", 2, "看我笑話"],
  ]);
  assert.deepEqual(noteFilterOptions([], SHOWS).categories.map((c) => c.count), [0, 0, 0]);
});

test("篩選名稱：全部筆記、三分類、場次名與找不到時防呆名稱", () => {
  const names = new Map([["s-nov", "第 2 季 11 月號"]]);
  assert.equal(noteFilterLabel(null, names), "全部筆記");
  assert.equal(noteFilterLabel({ kind: "category", category: "演出筆記" }, names), "演出筆記");
  assert.equal(noteFilterLabel({ kind: "category", category: "未分類筆記" }, names), "未分類筆記");
  assert.equal(noteFilterLabel({ kind: "show", showId: "s-nov" }, names), "第 2 季 11 月號");
  assert.equal(noteFilterLabel({ kind: "show", showId: "s-gone" }, names), "這場演出");
});

test("筆記頁網址：預設（全部＋最近更新）不帶參數；cat 用演出筆記／看笑營運／未分類筆記；來回一致", () => {
  assert.equal(ideasHref(), "/ideas");
  assert.equal(ideasHref({ sort: "updated_desc" }), "/ideas");
  assert.equal(ideasHref({ sort: "nearest_show" }), "/ideas?sort=nearest_show");
  assert.equal(ideasHref({ filter: { kind: "category", category: "未分類筆記" } }), `/ideas?cat=${encodeURIComponent("未分類筆記")}`);
  assert.equal(ideasHref({ filter: { kind: "show", showId: "s-nov" } }), "/ideas?show=s-nov");
  assert.equal(ideasHref({ archived: true }), "/ideas?archived=1");
  for (const filter of [
    { kind: "category", category: "演出筆記" },
    { kind: "category", category: "看笑營運" },
    { kind: "category", category: "未分類筆記" },
    { kind: "show", showId: "s-nov" },
  ] as const) {
    const href = ideasHref({ filter, sort: "created_asc", q: "音響" });
    const sp = Object.fromEntries(new URL(href, "http://x").searchParams);
    assert.deepEqual(parseNoteFilter(sp), filter);
    assert.equal(parseNoteSort(sp.sort), "created_asc");
    assert.equal(normalizeIdeasParams(sp).redirectTo, null, href);
  }
});

test("舊網址安全導回：v=、pick=、舊 cat 值、看不懂的參數都導到新網址，新網址不再導", () => {
  const n = (sp: Record<string, string | string[]>) => normalizeIdeasParams(sp).redirectTo;
  assert.equal(n({}), null);
  assert.equal(n({ v: "inbox" }), "/ideas");
  assert.equal(n({ v: "all", sort: "nearest_show" }), "/ideas?sort=nearest_show");
  assert.equal(n({ v: "archived" }), "/ideas?archived=1");
  assert.equal(n({ v: "archived", show: "s-nov" }), "/ideas?show=s-nov&archived=1");
  assert.equal(n({ cat: "未分演出" }), `/ideas?cat=${encodeURIComponent("未分類筆記")}`);
  assert.equal(n({ cat: "看我笑話" }), `/ideas?cat=${encodeURIComponent("演出筆記")}`);
  assert.equal(n({ cat: "廠商資訊" }), "/ideas");
  assert.equal(n({ pick: "shows" }), "/ideas");
  assert.equal(n({ sort: "weird" }), "/ideas");
  assert.equal(n({ sort: "nearest_show" }), null);
  assert.equal(n({ sort: "updated_desc" }), "/ideas");
  assert.equal(n({ cat: "其他" }), `/ideas?cat=${encodeURIComponent("未分類筆記")}`);
  assert.equal(n({ cat: "看笑營運" }), null);
  assert.equal(n({ cat: "未分類筆記" }), null);
  assert.equal(n({ show: "s-nov", q: "音響" }), null);
  const r = normalizeIdeasParams({ v: "archived", cat: "專場" });
  assert.equal(r.archived, true);
  assert.deepEqual(r.filter, { kind: "category", category: "演出筆記" });
});

test("排序：最近更新、建立時間新→舊、建立時間舊→新", () => {
  const items = [
    { id: "old-edited", createdAt: "2026-12-01T00:00:00Z", updatedAt: "2026-12-10T00:00:00Z" },
    { id: "newest", createdAt: "2026-12-08T00:00:00Z", updatedAt: "2026-12-08T00:00:00Z" },
    { id: "mid", createdAt: "2026-12-05T00:00:00Z", updatedAt: "2026-12-06T00:00:00Z" },
  ];
  assert.equal(parseNoteSort(undefined), "updated_desc"); // 預設最近更新（第四輪改回）
  assert.equal(parseNoteSort("nearest_show"), "nearest_show");
  assert.equal(parseNoteSort("weird"), "updated_desc");
  assert.deepEqual(ids(sortNotes(items, "updated_desc")), ["old-edited", "newest", "mid"]);
  assert.deepEqual(ids(sortNotes(items, "created_desc")), ["newest", "mid", "old-edited"]);
  assert.deepEqual(ids(sortNotes(items, "created_asc")), ["old-edited", "mid", "newest"]);
});

test("最近演出三區：① 尚未演出由近到遠 ② 其他筆記依最近更新 ③ 已演完最近演完在前；每場一組、組內依最近更新", () => {
  const items = [
    { id: "un-old", showId: null, showDate: null, createdAt: "2026-12-01T00:00:00Z", updatedAt: "2026-12-01T00:00:00Z" },
    { id: "un-new", showId: null, showDate: null, createdAt: "2026-12-02T00:00:00Z", updatedAt: "2026-12-13T00:00:00Z" },
    { id: "up-far", showId: "s-mar", showName: "三月場", showDate: "2027-03-14", createdAt: "2026-12-10T00:00:00Z", updatedAt: "2026-12-10T00:00:00Z" },
    { id: "up-near-old", showId: "s-dec", showName: "十二月場", showDate: "2026-12-20", createdAt: "2026-12-08T00:00:00Z", updatedAt: "2026-12-09T00:00:00Z" },
    { id: "up-near-new", showId: "s-dec", showName: "十二月場", showDate: "2026-12-20", createdAt: "2026-12-07T00:00:00Z", updatedAt: "2026-12-12T00:00:00Z" },
    { id: "up-today", showId: "s-today", showName: "今天場", showDate: "2026-12-14", createdAt: "2026-12-01T00:00:00Z", updatedAt: "2026-12-01T00:00:00Z" },
    { id: "past-far", showId: "s-oct", showName: "十月場", showDate: "2026-10-16", createdAt: "2026-10-01T00:00:00Z", updatedAt: "2026-10-01T00:00:00Z" },
    { id: "past-recent", showId: "s-nov", showName: "十一月場", showDate: "2026-11-22", createdAt: "2026-11-01T00:00:00Z", updatedAt: "2026-11-01T00:00:00Z" },
    { id: "past-nodate", showId: "s-nd", showName: "沒日期", showDate: null, createdAt: "2026-12-01T00:00:00Z", updatedAt: "2026-12-01T00:00:00Z" },
    { id: "past-recent-2", showId: "s-nov", showName: "十一月場", showDate: "2026-11-22", createdAt: "2026-11-02T00:00:00Z", updatedAt: "2026-12-11T00:00:00Z" },
  ];
  const sections = groupNotesByNearestShow(items, "2026-12-14");
  assert.deepEqual(
    sections.map((s) => [s.key, s.title, s.count, s.groups.map((g) => [g.showName, g.showDate, ids(g.notes)]), ids(s.notes)]),
    [
      ["upcoming", "尚未演出", 4, [
        ["今天場", "2026-12-14", ["up-today"]],
        ["十二月場", "2026-12-20", ["up-near-new", "up-near-old"]],
        ["三月場", "2027-03-14", ["up-far"]],
      ], []],
      ["others", "其他筆記", 2, [], ["un-new", "un-old"]],
      ["past", "已演完", 4, [
        ["十一月場", "2026-11-22", ["past-recent-2", "past-recent"]],
        ["十月場", "2026-10-16", ["past-far"]],
        ["沒日期", null, ["past-nodate"]],
      ], []],
    ],
  );
  // 只篩某一場：只輸出有資料的區塊與那一組
  const single = groupNotesByNearestShow([items[3], items[4]], "2026-12-14");
  assert.deepEqual(single.map((s) => [s.key, s.groups.length, ids(s.groups[0].notes)]), [["upcoming", 1, ["up-near-new", "up-near-old"]]]);
  assert.deepEqual(groupNotesByNearestShow([], "2026-12-14"), []);
});

test("演出清單拆分：清單只列即將演出（含明年）與今年已演完，其他年份與未定日期收進彈窗；搜尋可用名稱或日期", () => {
  const o = (id: string, name: string, performanceDate: string | null) => ({ id, name, performanceDate, series: "看我笑話" as const, count: 1 });
  const list = [
    o("a", "2025 春季場", "2025-04-01"), o("b", "跨年專場", "2026-12-31"), o("c", "12 月場", "2026-12-20"),
    o("d", "11 月場", "2026-11-22"), o("e", "2025 冬季場", "2025-12-01"), o("f", "神秘場", null), o("g", "今天場", "2026-12-14"),
    o("h", "明年 1 月場", "2027-01-24"), o("i", "3 月場", "2026-03-08"), o("j", "2024 場", "2024-06-01"),
  ];
  const g = splitShowPicker(list, "2026-12-14");
  assert.deepEqual(g.upcoming.map((s) => s.id), ["g", "c", "b", "h"]);
  assert.deepEqual(g.thisYear.map((s) => s.id), ["d", "i"]);
  assert.deepEqual(g.otherYears.map((y) => [y.year, y.shows.map((s) => s.id)]), [["2025", ["e", "a"]], ["2024", ["j"]], ["未定日期", ["f"]]]);
  assert.equal(g.otherCount, 4);
  const q = (query: string) => list.filter((s) => matchesShowQuery(s, query)).map((s) => s.id);
  assert.deepEqual(q("12/20"), ["c"]);
  assert.deepEqual(q("冬季 2025"), ["e"]);
  assert.deepEqual(q("2025-04"), ["a"]);
  assert.deepEqual(q(""), list.map((s) => s.id));
  assert.deepEqual(q("沒有這場"), []);
});

test("工具列快捷：今天以後最近三場、名稱去掉【】標記、不足三場就只回現有的", () => {
  const shows = [
    { id: "past", name: "11 月場", performanceDate: "2026-11-22" },
    { id: "far", name: "【假資料】2027 春季巡迴", performanceDate: "2027-03-14" },
    { id: "jan", name: "看我笑話 1 月場", performanceDate: "2027-01-24" },
    { id: "nye", name: "【假資料】跨年專場", performanceDate: "2026-12-31" },
    { id: "today", name: "今天場", performanceDate: "2026-12-14" },
    { id: "nodate", name: "未定", performanceDate: null },
  ];
  assert.deepEqual(quickUpcomingShows(shows, "2026-12-14").map((s) => [s.id, s.label]), [
    ["today", "12/14 今天場"], ["nye", "12/31 跨年專場"], ["jan", "1/24 看我笑話 1 月場"],
  ]);
  assert.deepEqual(quickUpcomingShows(shows, "2027-02-01").map((s) => s.id), ["far"]);
  assert.deepEqual(quickUpcomingShows(shows, "2028-01-01"), []);
  assert.equal(shortShowName("【假資料】【測試】 看我笑話  12 月場"), "看我笑話 12 月場");
  assert.equal(shortShowName("【只有標記】"), "【只有標記】");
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

test("詳情視窗：標題取筆記標題、內容是其後原文；沒有明顯標題時標題是完整首行、內容從第二行起不重複", () => {
  assert.deepEqual(noteDetailParts("# 開場段子\n\n**第一句**要快"), { title: "開場段子", body: "**第一句**要快" });
  assert.deepEqual(noteDetailParts("跨年倒數流程\n23:58 全員上台"), { title: "跨年倒數流程", body: "23:58 全員上台" });
  assert.deepEqual(noteDetailParts("只有一行的筆記"), { title: "只有一行的筆記", body: "" });
  const firstLine = "這是一段很長很長的第一行，".repeat(6);
  const p = noteDetailParts(firstLine + "\n第二行");
  assert.equal(p.title, firstLine);
  assert.equal(p.body, "第二行");
  assert.deepEqual(noteDetailParts("- 清單一\n- 清單二"), { title: "清單一", body: "- 清單二" });
  assert.deepEqual(noteDetailParts("https://example.com/a\n說明"), { title: "https://example.com/a", body: "https://example.com/a\n說明" });
  assert.deepEqual(noteDetailParts("  \n  "), { title: "（空白筆記）", body: "" });
});

test("卡片相對時間：剛剛／分鐘／小時／天，超過 7 天寫日期（台北時間，跨年加年份）", () => {
  const now = Date.parse("2026-12-14T02:00:00Z");
  assert.equal(relativeTime("2026-12-14T01:59:40Z", now), "剛剛");
  assert.equal(relativeTime("2026-12-14T01:55:00Z", now), "5 分鐘前");
  assert.equal(relativeTime("2026-12-13T23:00:00Z", now), "3 小時前");
  assert.equal(relativeTime("2026-12-11T02:00:00Z", now), "3 天前");
  assert.equal(relativeTime("2026-11-30T17:00:00Z", now), "12/1");
  assert.equal(relativeTime("2025-03-02T00:00:00+00:00", now), "2025/3/2");
  assert.equal(relativeTime("2026-12-14T03:00:00Z", now), "剛剛");
  assert.equal(relativeTime("壞掉", now), "");
});

test("搜尋命中標示：不分大小寫、多關鍵字、長字優先", () => {
  assert.deepEqual(highlightSegments("Hello 開場 hello", "hello"), [
    { text: "Hello", hit: true }, { text: " 開場 ", hit: false }, { text: "hello", hit: true },
  ]);
  assert.deepEqual(highlightSegments("開場段子", "開 開場"), [{ text: "開場", hit: true }, { text: "段子", hit: false }]);
  assert.deepEqual(highlightSegments("沒命中", "xyz"), [{ text: "沒命中", hit: false }]);
  assert.deepEqual(highlightSegments("文字", ""), [{ text: "文字", hit: false }]);
  assert.deepEqual(highlightSegments("", "a"), []);
});

test("搜尋命中前後文：命中字在卡片前段看得到就不用；藏在後面才回傳前後文", () => {
  assert.equal(noteHitSnippet("# 開場段子\n內容", "開場"), null);
  const long = "# 標題\n" + "前".repeat(120) + "關鍵字" + "後".repeat(60);
  const snip = noteHitSnippet(long, "關鍵字");
  assert.ok(snip && snip.startsWith("…") && snip.includes("關鍵字") && snip.endsWith("…"));
  assert.equal(noteHitSnippet("abc", "zzz"), null);
  assert.equal(noteHitSnippet("abc", " "), null);
});

test("場次標籤：日期＋短名，拿掉【假資料】與開頭的「看我笑話」", () => {
  assert.equal(showTagLabel("【假資料】看我笑話 12 月場", "2026-12-20"), "12/20 12 月場");
  assert.equal(showTagLabel("【假資料】跨年專場", "2026-12-31"), "12/31 跨年專場");
  assert.equal(showTagLabel("看我笑話", "2027-01-04"), "1/4 看我笑話");
  assert.equal(showTagLabel("現代問題維修中心 3", null), "現代問題維修中心 3");
});
