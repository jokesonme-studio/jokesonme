// 最後更新：2026-12-14 15:00（台北時間）
// 誰幫忙的：看笑小柏 worker（Claude Opus 5.5）
// 修改摘要：自訂分類：分類除了演出筆記／看笑營運／未分類筆記，還可以是成員新增的分類（validateCategoryName 檢查名稱、保留名不能用）；篩選選項、API 分類錯誤訊息改成動態清單。第八輪：詳情長標題改成完整首行且內文不再重複（noteDetailParts）；新增卡片相對時間、搜尋命中標示與命中前後文、卡片場次標籤短名。第六輪：新增 noteDetailParts（詳情視窗的標題與內容拆法）。第五輪：演出清單改成只列即將演出＋今年，其他年份改用 splitShowPicker 收進彈窗（matchesShowQuery 搜尋）。第四輪：預設排序改回最近更新；新增演出清單分組（即將演出＋依年份、可搜尋）與工具列三場快捷演出。第三輪：分類只剩「演出筆記／看笑營運／未分類筆記」、拿掉未關聯演出、預設排序改最近演出（尚未演出→其他筆記→已演完）並依場次分組、網址參數簡化與舊參數相容。
//
// 筆記的分類、篩選、排序與卡片摘要（change notes-claude-tools-and-filter；spec idea-library、claude-ticket-tools）。
// 分類：有掛演出＝演出筆記；沒掛演出且有 category（看笑營運或成員自訂的分類，存在 idea_categories）＝那個分類；其餘一律＝未分類筆記。
// 純函式，不碰資料庫；網頁與 /api/claude/notes 共用。
import { isShowSeries, seriesOf, type Show, type ShowSeries } from "./shows.ts";

export const SHOW_NOTES = "演出筆記";
export const OPS_NOTES = "看笑營運";
export const OTHER_NOTES = "未分類筆記";
/** 內建的三個分類（固定順序）；成員自訂的分類排在看笑營運和未分類筆記中間。 */
export const NOTE_CATEGORIES = [SHOW_NOTES, OPS_NOTES, OTHER_NOTES] as const;
/** 畫面與 API 上的分類名稱：內建三個或自訂分類的名稱。 */
export type NoteCategory = string;
/** 資料庫 ideas.category 的值：看笑營運或自訂分類的名稱（0021 外鍵指到 idea_categories.name）；null＝未分類筆記。 */
export type ExtraNoteCategory = string;

/** 舊的分類值都當未分類筆記：未分演出（第二輪以前）、其他／其他筆記（第三輪初稿）。演出類別則當演出筆記。 */
const LEGACY_UNCATEGORIZED = new Set(["未分演出", "其他", "其他筆記"]);

export const CATEGORY_NAME_MAX = 20;
/** 自訂分類不能用的名稱（和 0021 的 check 一致）：系統分類、篩選用字、舊參數、演出類別。 */
export const RESERVED_CATEGORY_NAMES: readonly string[] = [
  SHOW_NOTES, OTHER_NOTES, "全部", "全部筆記", "已封存", ...LEGACY_UNCATEGORIZED, "看我笑話", "現代問題維修中心", "專場",
];

/** 可以存進 ideas.category 的名稱格式（不檢查分類表裡有沒有）：前後沒空白、1～20 字、不是保留名。 */
export const isExtraNoteCategory = (v: unknown): v is ExtraNoteCategory =>
  typeof v === "string" && v === v.trim() && validateCategoryName(v).ok;

/** 檢查新分類名稱：去頭尾空白、不能空白、最多 20 字、不能有換行等控制字元、不能和保留名撞名。 */
export function validateCategoryName(raw: unknown): { ok: true; value: string } | { ok: false; error: string } {
  const value = typeof raw === "string" ? raw.trim() : "";
  if (!value) return { ok: false, error: "請輸入分類名稱" };
  if ([...value].length > CATEGORY_NAME_MAX) return { ok: false, error: `分類名稱最多 ${CATEGORY_NAME_MAX} 字` };
  if (/[\u0000-\u001f\u007f]/.test(value)) return { ok: false, error: "分類名稱不能有換行或特殊字元" };
  if (RESERVED_CATEGORY_NAMES.includes(value)) return { ok: false, error: `「${value}」是系統用的名稱，請換一個分類名稱` };
  return { ok: true, value };
}

/** 依固定順序排好的分類名稱：演出筆記、看笑營運、自訂分類（依建立順序）、未分類筆記。 */
export function orderedCategories(custom: readonly string[] = []): string[] {
  const extra = custom.filter((c, i) => c !== OPS_NOTES && isExtraNoteCategory(c) && custom.indexOf(c) === i);
  return [SHOW_NOTES, OPS_NOTES, ...extra, OTHER_NOTES];
}

export const NOTE_MAX_LENGTH = 4000;

type ShowLike = Pick<Show, "id" | "name" | "type" | "series" | "performanceDate">;
type NoteLike = { showId: string | null; category?: ExtraNoteCategory | string | null };
export type NoteFilter =
  | { kind: "category"; category: NoteCategory }
  | { kind: "show"; showId: string }
  /** 只給 API 舊參數 category=看我笑話 等用；網頁不產生。 */
  | { kind: "series"; series: ShowSeries };

export function noteCategory(show: unknown, customCategory?: string | null): NoteCategory {
  if (show) return SHOW_NOTES;
  return isExtraNoteCategory(customCategory) ? customCategory : OTHER_NOTES;
}

/**
 * 分類文字（新值或舊值）轉成篩選條件；不認得回 null。legacy＝用了舊寫法（網頁會導向新網址）。
 * known：目前有的自訂分類；不給（網頁網址）時，任何格式正確的名稱都當成分類（不存在就是空清單）。
 */
export function parseCategoryInput(raw: string, known?: readonly string[]): { filter: NoteFilter; legacy: boolean } | null {
  const v = raw.trim();
  if (!v) return null;
  if ((NOTE_CATEGORIES as readonly string[]).includes(v)) return { filter: { kind: "category", category: v }, legacy: false };
  if (LEGACY_UNCATEGORIZED.has(v)) return { filter: { kind: "category", category: OTHER_NOTES }, legacy: true };
  if (isShowSeries(v)) return { filter: { kind: "series", series: v }, legacy: true };
  if (isExtraNoteCategory(v) && (!known || known.includes(v))) return { filter: { kind: "category", category: v }, legacy: false };
  return null;
}

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v)?.trim() ?? "";

/** 網頁網址的 cat／show 轉成篩選條件；show 優先。舊的演出類別值在網頁上一律當「演出筆記」。 */
export function parseNoteFilter(sp: { cat?: string | string[]; show?: string | string[] }): NoteFilter | null {
  const show = one(sp.show);
  if (show) return { kind: "show", showId: show };
  const parsed = parseCategoryInput(one(sp.cat));
  if (!parsed) return null;
  return parsed.filter.kind === "series" ? { kind: "category", category: SHOW_NOTES } : parsed.filter;
}

export function matchesNoteFilter(note: NoteLike, filter: NoteFilter | null, showsById: ReadonlyMap<string, ShowLike>): boolean {
  if (!filter) return true;
  if (filter.kind === "show") return note.showId === filter.showId;
  const show = note.showId ? showsById.get(note.showId) : undefined;
  if (filter.kind === "series") return !!show && seriesOf(show) === filter.series;
  return noteCategory(note.showId, note.category) === filter.category;
}

export function filterNotes<T extends NoteLike>(notes: T[], filter: NoteFilter | null, showsById: ReadonlyMap<string, ShowLike>): T[] {
  return filter ? notes.filter((n) => matchesNoteFilter(n, filter, showsById)) : notes;
}

export type CategoryOption = { category: NoteCategory; count: number };
export type ShowOption = { id: string; name: string; performanceDate: string | null; series: ShowSeries; count: number };

/** 最新場次在前（日期大的在前，含未來場），沒日期的依名稱排最後。 */
function compareShowNewestFirst(a: Pick<ShowOption, "performanceDate" | "name">, b: Pick<ShowOption, "performanceDate" | "name">): number {
  if (a.performanceDate && b.performanceDate) return b.performanceDate.localeCompare(a.performanceDate) || a.name.localeCompare(b.name, "zh-Hant");
  if (a.performanceDate) return -1;
  if (b.performanceDate) return 1;
  return a.name.localeCompare(b.name, "zh-Hant");
}

/** 所有分類（固定順序，含 0 則；自訂分類照 custom 的順序）與「這份清單裡有筆記」的演出，各附筆數；演出最新場次在前。 */
export function noteFilterOptions(notes: NoteLike[], shows: ShowLike[], custom: readonly string[] = []): { categories: CategoryOption[]; shows: ShowOption[] } {
  const byId = new Map(shows.map((s) => [s.id, s]));
  const perCategory = new Map<NoteCategory, number>();
  const perShow = new Map<string, number>();
  for (const n of notes) {
    const c = noteCategory(n.showId, n.category);
    perCategory.set(c, (perCategory.get(c) ?? 0) + 1);
    if (n.showId && byId.has(n.showId)) perShow.set(n.showId, (perShow.get(n.showId) ?? 0) + 1);
  }
  const showOptions: ShowOption[] = [...perShow].map(([id, count]) => {
    const s = byId.get(id)!;
    return { id, name: s.name, performanceDate: s.performanceDate, series: seriesOf(s), count };
  });
  showOptions.sort(compareShowNewestFirst);
  // 筆記上有、但分類清單沒傳進來的自訂分類也列出來（不會漏掉筆記）
  const seen = [...perCategory.keys()].filter((c) => !(NOTE_CATEGORIES as readonly string[]).includes(c) && !custom.includes(c));
  const categories = orderedCategories([...custom, ...seen]).map((category) => ({ category, count: perCategory.get(category) ?? 0 }));
  return { categories, shows: showOptions };
}

/** 篩選條件在畫面上的名稱（工具列狀態、空清單提示）；null＝全部筆記；找不到那場演出時用「這場演出」。 */
export function noteFilterLabel(filter: NoteFilter | null, showNames: ReadonlyMap<string, string>): string {
  if (!filter) return "全部筆記";
  if (filter.kind === "category") return filter.category;
  if (filter.kind === "series") return filter.series;
  return showNames.get(filter.showId) ?? "這場演出";
}

export type NoteSort = "nearest_show" | "updated_desc" | "created_desc" | "created_asc";
export const DEFAULT_NOTE_SORT: NoteSort = "updated_desc";
export const NOTE_SORT_OPTIONS: readonly { value: NoteSort; label: string }[] = [
  { value: "updated_desc", label: "最近更新" },
  { value: "nearest_show", label: "最近演出" },
  { value: "created_desc", label: "建立時間（新→舊）" },
  { value: "created_asc", label: "建立時間（舊→新）" },
];
const isNoteSort = (v: unknown): v is NoteSort => NOTE_SORT_OPTIONS.some((o) => o.value === v);

export function parseNoteSort(raw: string | string[] | undefined): NoteSort {
  const v = one(raw);
  return isNoteSort(v) ? v : DEFAULT_NOTE_SORT;
}

function isoMs(iso: string | undefined): number {
  if (!iso) return 0;
  const ms = Date.parse(iso);
  return Number.isNaN(ms) ? 0 : ms;
}

function compareUpdatedDesc(a: { createdAt: string; updatedAt?: string }, b: { createdAt: string; updatedAt?: string }): number {
  const diff = isoMs(b.updatedAt ?? b.createdAt) - isoMs(a.updatedAt ?? a.createdAt);
  return diff !== 0 ? diff : isoMs(b.createdAt) - isoMs(a.createdAt);
}

export function sortNotes<T extends { createdAt: string; updatedAt?: string }>(notes: T[], sort: NoteSort): T[] {
  const copy = [...notes];
  copy.sort((a, b) => {
    if (sort === "created_asc") return isoMs(a.createdAt) - isoMs(b.createdAt);
    if (sort === "created_desc") return isoMs(b.createdAt) - isoMs(a.createdAt);
    return compareUpdatedDesc(a, b);
  });
  return copy;
}

type NearestNote = { showId: string | null; showName?: string | null; showDate: string | null; createdAt: string; updatedAt?: string };
export type NearestShowKey = "upcoming" | "past" | "others";
export type NearestShowGroup<T> = { showId: string; showName: string | null; showDate: string | null; notes: T[] };
export type NearestShowSection<T> = {
  key: NearestShowKey;
  title: string;
  count: number;
  /** 演出區：每場一組（場次小標題＋組內筆記）；其他筆記區為空陣列。 */
  groups: NearestShowGroup<T>[];
  /** 其他筆記區的筆記；演出區為空陣列。 */
  notes: T[];
};

/**
 * 「最近演出」三區（today 以台北 YYYY-MM-DD 傳入；演出當天算尚未演出）：
 * ① 尚未演出：每場一組，場次由近到遠；
 * ② 其他筆記（看笑營運＋未分類筆記，所有非演出分類；小標題叫「其他筆記」）：不分組，依最近更新；
 * ③ 已演完：每場一組，最近演完在前，沒日期的場次放最後。
 * 組內一律依最近更新排；同一天的場次依名稱排。
 */
export function groupNotesByNearestShow<T extends NearestNote>(notes: T[], today: string): NearestShowSection<T>[] {
  const byShow = new Map<string, NearestShowGroup<T>>();
  const others: T[] = [];
  for (const n of notes) {
    if (!n.showId) {
      others.push(n);
      continue;
    }
    let g = byShow.get(n.showId);
    if (!g) {
      g = { showId: n.showId, showName: n.showName ?? null, showDate: n.showDate, notes: [] };
      byShow.set(n.showId, g);
    }
    g.notes.push(n);
  }
  const groups = [...byShow.values()];
  for (const g of groups) g.notes.sort(compareUpdatedDesc);
  const byName = (a: NearestShowGroup<T>, b: NearestShowGroup<T>) =>
    (a.showName ?? "").localeCompare(b.showName ?? "", "zh-Hant") || a.showId.localeCompare(b.showId);
  const upcoming = groups
    .filter((g) => g.showDate && g.showDate >= today)
    .sort((a, b) => a.showDate!.localeCompare(b.showDate!) || byName(a, b));
  const past = groups
    .filter((g) => !g.showDate || g.showDate < today)
    .sort((a, b) => {
      if (a.showDate && b.showDate) return b.showDate.localeCompare(a.showDate) || byName(a, b);
      if (a.showDate) return -1;
      if (b.showDate) return 1;
      return byName(a, b);
    });
  others.sort(compareUpdatedDesc);
  const total = (gs: NearestShowGroup<T>[]) => gs.reduce((n, g) => n + g.notes.length, 0);
  const sections: NearestShowSection<T>[] = [
    { key: "upcoming", title: "尚未演出", count: total(upcoming), groups: upcoming, notes: [] },
    { key: "others", title: "其他筆記", count: others.length, groups: [], notes: others },
    { key: "past", title: "已演完", count: total(past), groups: past, notes: [] },
  ];
  return sections.filter((s) => s.count > 0);
}

export type ShowPickerYear = { year: string; shows: ShowOption[] };
export type ShowPickerSplit = {
  /** 今天（含）以後的場次，日期近的在前；跨到明年也算。 */
  upcoming: ShowOption[];
  /** 今年（台北）已演完的場次，新的在前。 */
  thisYear: ShowOption[];
  /** 其他年份（已演完、不是今年；沒日期歸「未定日期」放最後），新年份在前、組內新的在前。 */
  otherYears: ShowPickerYear[];
  otherCount: number;
};

/** 演出名稱或日期（M/D、YYYY-MM-DD）是否含搜尋字；多個關鍵字要全部命中，沒輸入就全中。 */
export function matchesShowQuery(s: Pick<ShowOption, "name" | "performanceDate">, query: string): boolean {
  const tokens = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (tokens.length === 0) return true;
  const md = s.performanceDate ? `${Number(s.performanceDate.slice(5, 7))}/${Number(s.performanceDate.slice(8, 10))}` : "";
  const hay = `${s.name} ${s.performanceDate ?? ""} ${md}`.toLowerCase();
  return tokens.every((t) => hay.includes(t));
}

/**
 * 篩選清單裡「演出筆記」的場次拆法：清單只列「即將演出」＋「今年已演完」，
 * 其餘年份收進「其他年份…」彈窗（依年份分組）。today 是台北日期 YYYY-MM-DD。
 */
export function splitShowPicker(shows: ShowOption[], today: string): ShowPickerSplit {
  const year = today.slice(0, 4);
  const upcoming = shows
    .filter((s) => s.performanceDate && s.performanceDate >= today)
    .sort((a, b) => a.performanceDate!.localeCompare(b.performanceDate!) || a.name.localeCompare(b.name, "zh-Hant"));
  const thisYear: ShowOption[] = [];
  const byYear = new Map<string, ShowOption[]>();
  for (const s of shows) {
    if (s.performanceDate && s.performanceDate >= today) continue;
    const y = s.performanceDate ? s.performanceDate.slice(0, 4) : "未定日期";
    if (y === year) thisYear.push(s);
    else byYear.set(y, [...(byYear.get(y) ?? []), s]);
  }
  thisYear.sort(compareShowNewestFirst);
  const otherYears = [...byYear]
    .sort(([a], [b]) => (a === "未定日期" ? 1 : b === "未定日期" ? -1 : b.localeCompare(a)))
    .map(([y, ss]) => ({ year: y, shows: ss.sort(compareShowNewestFirst) }));
  return { upcoming, thisYear, otherYears, otherCount: otherYears.reduce((n, y) => n + y.shows.length, 0) };
}

export type QuickShow = { id: string; name: string; performanceDate: string; label: string };

/** 演出名稱的精簡版（快捷按鈕用）：拿掉開頭的【…】標記與多餘空白，例如「【假資料】看我笑話 12 月場」→「看我笑話 12 月場」。 */
export function shortShowName(name: string): string {
  const s = name.replace(/^(\s*【[^】]*】)+/, "").replace(/\s+/g, " ").trim();
  return s || name.trim();
}

/** 工具列快捷：今天（台北）以後日期最近的三場演出；不足三場就只回現有的。 */
export function quickUpcomingShows(shows: Pick<Show, "id" | "name" | "performanceDate">[], today: string, n = 3): QuickShow[] {
  return shows
    .filter((s): s is typeof s & { performanceDate: string } => !!s.performanceDate && s.performanceDate >= today)
    .sort((a, b) => a.performanceDate.localeCompare(b.performanceDate) || a.name.localeCompare(b.name, "zh-Hant"))
    .slice(0, n)
    .map((s) => ({
      id: s.id,
      name: s.name,
      performanceDate: s.performanceDate,
      label: `${Number(s.performanceDate.slice(5, 7))}/${Number(s.performanceDate.slice(8, 10))} ${shortShowName(s.name)}`,
    }));
}

/** 搜尋筆記標題與內文：以空白切分多關鍵字，不分大小寫，全部命中才符合。 */
export function matchesNoteQuery(text: string, query: string): boolean {
  const tokens = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (tokens.length === 0) return true;
  const hay = text.toLowerCase();
  return tokens.every((t) => hay.includes(t));
}

function stripInlineMd(line: string): string {
  return line
    .replace(/^#{1,3}\s+/, "")
    .replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, "$1")
    .replace(/\*\*([^*]+)\*\*/g, "$1")
    .replace(/\*([^*]+)\*/g, "$1")
    .replace(/`([^`]+)`/g, "$1")
    .trim();
}

export type NoteCardPreview = {
  title: string | null;
  body: string;
};

/**
 * 詳情視窗用：標題＝卡片預覽的標題（# 開頭、單行短筆記或簡短首行），內容＝標題那一行之後的原文（保留 Markdown）。
 * 沒有明顯標題（首行很長、清單、引用）時，標題直接用完整的第一行（去掉清單／引用符號），內容從第二行開始，不重複顯示。
 * 首行是網址時標題用網址摘要，內容保留全文（讓網址仍可點）。
 */
export function noteDetailParts(text: string): { title: string; body: string } {
  const lines = text.replace(/\r\n?/g, "\n").split("\n");
  const firstIdx = lines.findIndex((l) => l.trim().length > 0);
  if (firstIdx === -1) return { title: "（空白筆記）", body: "" };
  const preview = parseNoteCard(text);
  const rest = lines.slice(firstIdx + 1).join("\n").trim();
  if (preview.title) return { title: preview.title, body: rest };
  const first = lines[firstIdx].trim();
  if (/^https?:\/\//.test(first)) return { title: noteExcerpt(first, 60), body: text.trim() };
  return { title: stripInlineMd(first.replace(/^([-*>]|\d{1,3}[.)])\s*/, "")), body: rest };
}

/** 卡片底部的相對時間：剛剛／N 分鐘前／N 小時前／N 天前（7 天內）；更早寫日期（今年 M/D，跨年 YYYY/M/D，台北時間）。 */
export function relativeTime(iso: string, nowMs: number): string {
  const t = Date.parse(iso);
  if (Number.isNaN(t)) return "";
  const diff = Math.max(0, nowMs - t);
  const min = Math.floor(diff / 60000);
  if (min < 1) return "剛剛";
  if (min < 60) return `${min} 分鐘前`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return `${hr} 小時前`;
  const day = Math.floor(hr / 24);
  if (day < 7) return `${day} 天前`;
  const tp = new Date(t + 8 * 3600000);
  const np = new Date(nowMs + 8 * 3600000);
  const md = `${tp.getUTCMonth() + 1}/${tp.getUTCDate()}`;
  return tp.getUTCFullYear() === np.getUTCFullYear() ? md : `${tp.getUTCFullYear()}/${md}`;
}

/** 搜尋關鍵字（空白切分、轉小寫、去重，長的先比對，避免短字搶走長字的標示）。 */
function queryTokens(query: string): string[] {
  return [...new Set(query.trim().toLowerCase().split(/\s+/).filter(Boolean))].sort((a, b) => b.length - a.length);
}

/** 把文字切成命中／非命中片段（不分大小寫），給 <mark> 標示用；沒有關鍵字就整段回傳。 */
export function highlightSegments(text: string, query: string): { text: string; hit: boolean }[] {
  const tokens = queryTokens(query);
  if (tokens.length === 0 || !text) return text ? [{ text, hit: false }] : [];
  const lower = text.toLowerCase();
  const out: { text: string; hit: boolean }[] = [];
  let i = 0;
  let plainStart = 0;
  while (i < text.length) {
    const tok = tokens.find((t) => lower.startsWith(t, i));
    if (tok) {
      if (i > plainStart) out.push({ text: text.slice(plainStart, i), hit: false });
      out.push({ text: text.slice(i, i + tok.length), hit: true });
      i += tok.length;
      plainStart = i;
    } else {
      i += 1;
    }
  }
  if (plainStart < text.length) out.push({ text: text.slice(plainStart), hit: false });
  return out;
}

/**
 * 卡片命中前後文：搜尋時，如果命中的字不在卡片看得到的前段（標題＋內文前 visible 字），
 * 回傳「…前文命中字後文…」讓人看得出為什麼符合；看得到或沒命中就回 null。
 */
export function noteHitSnippet(text: string, query: string, visible = 90, radius = 22): string | null {
  const tokens = queryTokens(query);
  if (tokens.length === 0) return null;
  const preview = parseNoteCard(text);
  const flat = [preview.title ?? "", preview.body].filter(Boolean).join(" ").replace(/\s+/g, " ").trim();
  const lower = flat.toLowerCase();
  const positions = tokens.map((t) => lower.indexOf(t)).filter((p) => p >= 0);
  if (positions.length === 0) return null;
  if (positions.some((p) => p < visible)) return null;
  const at = Math.min(...positions);
  const start = Math.max(0, at - radius);
  const end = Math.min(flat.length, at + radius * 2);
  return `${start > 0 ? "…" : ""}${flat.slice(start, end).trim()}${end < flat.length ? "…" : ""}`;
}

/**
 * 卡片／詳情的場次標籤：「日期＋短名」，例如「【假資料】看我笑話 12 月場」2026-12-20 →「12/20 12 月場」。
 * 短名＝拿掉【…】標記，再拿掉開頭的主系列「看我笑話」（剩下空的就保留原名）；沒有日期只回短名。
 */
export function showTagLabel(name: string | null, performanceDate: string | null): string {
  const base = shortShowName(name ?? SHOW_NOTES);
  const short = base.replace(/^看我笑話\s*/, "").trim() || base;
  if (!performanceDate) return short;
  return `${Number(performanceDate.slice(5, 7))}/${Number(performanceDate.slice(8, 10))} ${short}`;
}

/** 把筆記文字整理成卡片預覽：拆出標題（# 開頭、單行短筆記、或簡短首行）與清理後內文，不擷取圖片。 */
export function parseNoteCard(text: string): NoteCardPreview {
  const rawLines = text.replace(/\r\n?/g, "\n").split("\n");
  const firstIdx = rawLines.findIndex((l) => l.trim().length > 0);
  if (firstIdx === -1) return { title: null, body: "" };

  const firstRaw = rawLines[firstIdx].trim();
  const restCleaned = rawLines
    .slice(firstIdx + 1)
    .map((l) => l.trim())
    .filter((l) => l.length > 0 && !/^-{3,}$/.test(l))
    .map((l) => stripInlineMd(l.replace(/^>\s?/, "")));

  const isHeading = /^#{1,3}\s+/.test(firstRaw);
  const firstPlain = stripInlineMd(firstRaw);
  const isSpecialBlock = /^[-*]\s+/.test(firstRaw) || /^\d{1,3}[.)]\s+/.test(firstRaw) || /^>\s?/.test(firstRaw) || /^https?:\/\//.test(firstRaw);

  // 只有單行標題（無內文）：與有內文的卡片使用相同的粗體標題樣式
  if (restCleaned.length === 0 && (isHeading || (!isSpecialBlock && [...firstPlain].length <= 80))) {
    return { title: firstPlain, body: "" };
  }

  if (isHeading || (restCleaned.length > 0 && !isSpecialBlock && [...firstPlain].length <= 60)) {
    return { title: firstPlain, body: restCleaned.join("\n") };
  }

  return {
    title: null,
    body: [stripInlineMd(firstRaw.replace(/^>\s?/, "")), ...restCleaned].join("\n"),
  };
}

/** 筆記頁網址：cat（演出筆記｜看笑營運｜自訂分類｜未分類筆記）或 show（演出 id）、archived=1、sort（預設最近更新不寫）、q。 */
export function ideasHref(o: { archived?: boolean; filter?: NoteFilter | null; sort?: NoteSort; q?: string } = {}): string {
  const q = new URLSearchParams();
  if (o.filter?.kind === "show") q.set("show", o.filter.showId);
  else if (o.filter?.kind === "category") q.set("cat", o.filter.category);
  else if (o.filter?.kind === "series") q.set("cat", SHOW_NOTES);
  if (o.archived) q.set("archived", "1");
  if (o.sort && o.sort !== DEFAULT_NOTE_SORT) q.set("sort", o.sort);
  if (o.q?.trim()) q.set("q", o.q.trim());
  const s = q.toString();
  return s ? `/ideas?${s}` : "/ideas";
}

/**
 * 讀筆記頁網址並判斷要不要導向新網址：舊的 v=（inbox／all／archived）、pick=、舊 cat 值（未分演出、演出類別、
 * 其他、其他筆記）、看不懂的 cat 或 sort 都會導到等價的新網址（看不懂的就拿掉＝回預設），不會壞頁。
 */
export function normalizeIdeasParams(sp: Record<string, string | string[] | undefined>): {
  archived: boolean;
  filter: NoteFilter | null;
  sort: NoteSort;
  q: string;
  /** note=<id> 直接打開那則、new=1 直接開新增；其他參數照舊 */
  open: string | null;
  redirectTo: string | null;
} {
  const v = one(sp.v);
  const archived = one(sp.archived) === "1" || v === "archived";
  const filter = parseNoteFilter({ cat: sp.cat, show: sp.show });
  const sort = parseNoteSort(sp.sort);
  const q = one(sp.q);
  const canonical = ideasHref({ archived, filter, sort, q });
  const known = new Set(["cat", "show", "archived", "sort", "q"]);
  const current = new URLSearchParams();
  for (const [k, val] of Object.entries(sp)) {
    if (val === undefined || ["note", "new", "capture", "text", "date"].includes(k)) continue; // capture… 是「記一筆」的連結，由面板讀完自己清掉
    for (const x of Array.isArray(val) ? val : [val]) current.append(k, x);
  }
  const currentHref = current.toString() ? `/ideas?${current}` : "/ideas";
  const hasUnknown = [...current.keys()].some((k) => !known.has(k));
  const needs = hasUnknown || currentHref !== canonical;
  const open = one(sp.note) || (one(sp.new) === "1" ? "new" : null);
  return { archived, filter, sort, q, open, redirectTo: needs ? canonical : null };
}

/** 用 id 或完整名稱（去頭尾空白）找演出；找不到回 null。 */
export function resolveShow<S extends { id: string; name: string }>(shows: S[], input: string): S | null {
  const q = input.trim();
  if (!q) return null;
  return shows.find((s) => s.id === q) ?? shows.find((s) => s.name.trim() === q) ?? null;
}

export type TextCheck = { ok: true; value: string } | { ok: false; error: string };

export function validateNoteText(raw: unknown): TextCheck {
  const value = typeof raw === "string" ? raw.trim() : "";
  if (!value) return { ok: false, error: "請填寫筆記內容" };
  if ([...value].length > NOTE_MAX_LENGTH) return { ok: false, error: `筆記內容最多 ${NOTE_MAX_LENGTH} 字` };
  return { ok: true, value };
}

/** 列表用的單行摘要：空白與換行壓成一個空白，超過 max 字截斷加「…」。 */
export function noteExcerpt(text: string, max = 80): string {
  const flat = text.replace(/\s+/g, " ").trim();
  const chars = [...flat];
  return chars.length > max ? `${chars.slice(0, max).join("")}…` : flat;
}

/** 分類不認得時的錯誤訊息（列出目前所有分類）。 */
export const noteCategoryError = (custom: readonly string[] = []) => `分類只能是：${orderedCategories(custom).join("、")}`;
export const NOTE_CATEGORY_ERROR = noteCategoryError();
export const showNotFound = (input: string) => `找不到這場演出：${input.trim()}`;
