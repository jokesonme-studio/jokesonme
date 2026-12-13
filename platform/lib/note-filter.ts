// 最後更新：2026-12-13 16:30（台北時間）
// 誰幫忙的：Claude Code（Claude Opus 5.5）
// 修改摘要：新增筆記頁「演出場次」視窗用的純函式：場次依類別分組、篩選名稱、筆記頁網址。
//
// 筆記的分類與篩選（change notes-claude-tools-and-filter；spec idea-library「Filter notes by category or show」、
// claude-ticket-tools「Note API」）。分類＝筆記所屬演出的演出類別（seriesOf），沒有演出＝「未分演出」。
// 純函式，不碰資料庫；網頁與 /api/claude/notes 共用。
import { seriesOf, SHOW_SERIES, type Show, type ShowSeries } from "./shows.ts";

export const NO_SHOW = "未分演出";
export type NoteCategory = ShowSeries | typeof NO_SHOW;
export const NOTE_CATEGORIES: readonly NoteCategory[] = [...SHOW_SERIES, NO_SHOW];
export const isNoteCategory = (v: unknown): v is NoteCategory => typeof v === "string" && (NOTE_CATEGORIES as readonly string[]).includes(v);

export const NOTE_MAX_LENGTH = 4000;

type ShowLike = Pick<Show, "id" | "name" | "type" | "series" | "performanceDate">;
export type NoteFilter = { kind: "category"; category: NoteCategory } | { kind: "show"; showId: string };

export function noteCategory(show: Pick<Show, "name" | "type" | "series"> | null | undefined): NoteCategory {
  return show ? seriesOf(show) : NO_SHOW;
}

/** 網址的 cat／show 轉成篩選條件；show 優先，不認得的分類當作沒有篩選。 */
export function parseNoteFilter(sp: { cat?: string | string[]; show?: string | string[] }): NoteFilter | null {
  const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v)?.trim() ?? "";
  const show = one(sp.show);
  if (show) return { kind: "show", showId: show };
  const cat = one(sp.cat);
  return isNoteCategory(cat) ? { kind: "category", category: cat } : null;
}

export function matchesNoteFilter(showId: string | null, filter: NoteFilter | null, showsById: ReadonlyMap<string, ShowLike>): boolean {
  if (!filter) return true;
  if (filter.kind === "show") return showId === filter.showId;
  return noteCategory(showId ? showsById.get(showId) : null) === filter.category;
}

export function filterNotes<T extends { showId: string | null }>(notes: T[], filter: NoteFilter | null, showsById: ReadonlyMap<string, ShowLike>): T[] {
  return filter ? notes.filter((n) => matchesNoteFilter(n.showId, filter, showsById)) : notes;
}

/** 這個篩選條件下，換到哪些演出仍會留在清單裡（給畫面判斷要不要立即移除卡片）。null＝沒有篩選。 */
export function matchingShowIds(filter: NoteFilter | null, shows: ShowLike[]): string[] | null {
  if (!filter) return null;
  if (filter.kind === "show") return [filter.showId];
  return shows.filter((s) => noteCategory(s) === filter.category).map((s) => s.id);
}

export type CategoryOption = { category: NoteCategory; count: number };
export type ShowOption = { id: string; name: string; performanceDate: string | null; category: NoteCategory; count: number };

/** 分類（固定順序，含 0 則的）與「這份清單裡有筆記」的演出，各附筆數。演出依日期新到舊，沒日期的依名稱排最後。 */
export function noteFilterOptions(notes: { showId: string | null }[], shows: ShowLike[]): { categories: CategoryOption[]; shows: ShowOption[] } {
  const byId = new Map(shows.map((s) => [s.id, s]));
  const perCategory = new Map<NoteCategory, number>();
  const perShow = new Map<string, number>();
  for (const n of notes) {
    const show = n.showId ? byId.get(n.showId) : undefined;
    const c = noteCategory(show);
    perCategory.set(c, (perCategory.get(c) ?? 0) + 1);
    if (show) perShow.set(show.id, (perShow.get(show.id) ?? 0) + 1);
  }
  const showOptions = [...perShow].map(([id, count]) => {
    const s = byId.get(id)!;
    return { id, name: s.name, performanceDate: s.performanceDate, category: noteCategory(s), count };
  });
  showOptions.sort((a, b) => {
    if (a.performanceDate && b.performanceDate) return b.performanceDate.localeCompare(a.performanceDate) || a.name.localeCompare(b.name, "zh-Hant");
    if (a.performanceDate) return -1;
    if (b.performanceDate) return 1;
    return a.name.localeCompare(b.name, "zh-Hant");
  });
  return { categories: NOTE_CATEGORIES.map((category) => ({ category, count: perCategory.get(category) ?? 0 })), shows: showOptions };
}

export type ShowGroup = { category: ShowSeries; count: number; shows: ShowOption[] };

/** 「演出場次」視窗：依演出類別（固定順序）分組，只留有筆記的類別；組內維持 noteFilterOptions 的排序。 */
export function groupShowOptions(shows: ShowOption[]): ShowGroup[] {
  return SHOW_SERIES.map((category) => {
    const list = shows.filter((s) => s.category === category);
    return { category, count: list.reduce((n, s) => n + s.count, 0), shows: list };
  }).filter((g) => g.shows.length > 0);
}

/** 篩選條件在畫面上的名稱（tab、空清單提示用）；找不到那場演出時用「這場演出」。 */
export function noteFilterLabel(filter: NoteFilter | null, showNames: ReadonlyMap<string, string>): string | null {
  if (!filter) return null;
  return filter.kind === "category" ? filter.category : (showNames.get(filter.showId) ?? "這場演出");
}

export type IdeasView = "all" | "inbox" | "archived";

/** 筆記頁網址：v（分頁）、show／cat（篩選，與 API、MCP 的 show／category 同義）、pick=shows（開「演出場次」視窗）。 */
export function ideasHref(o: { view?: IdeasView; filter?: NoteFilter | null; pick?: boolean } = {}): string {
  const q = new URLSearchParams();
  if (o.view && o.view !== "all") q.set("v", o.view);
  if (o.filter?.kind === "show") q.set("show", o.filter.showId);
  else if (o.filter?.kind === "category") q.set("cat", o.filter.category);
  if (o.pick) q.set("pick", "shows");
  const s = q.toString();
  return s ? `/ideas?${s}` : "/ideas";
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

export const NOTE_CATEGORY_ERROR = `分類只能是：${NOTE_CATEGORIES.join("、")}`;
export const showNotFound = (input: string) => `找不到這場演出：${input.trim()}`;
