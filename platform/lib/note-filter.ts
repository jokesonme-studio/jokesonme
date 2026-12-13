// 最後更新：2026-12-14 07:52（台北時間）
// 誰幫忙的：看笑小柏 worker（Antigravity）
// 修改摘要：擴充非演出分類（廠商資訊、看我笑話營運）、排序（最近更新／建立時間新舊）、關鍵字搜尋與卡片標題／摘要／縮圖擷取純函式。
//
// 筆記的分類、篩選、排序與卡片摘要（change notes-claude-tools-and-filter；spec idea-library、claude-ticket-tools）。
// 分類＝筆記所屬演出的演出類別（seriesOf），沒有演出時可為「廠商資訊」、「看我笑話營運」，否則為「未分演出」。
// 純函式，不碰資料庫；網頁與 /api/claude/notes 共用。
import { seriesOf, SHOW_SERIES, type Show, type ShowSeries } from "./shows.ts";
import { SAFE_IMAGE_URL_RE } from "./markdown.ts";

export const NO_SHOW = "未分演出";
export const EXTRA_NOTE_CATEGORIES = ["廠商資訊", "看我笑話營運"] as const;
export type ExtraNoteCategory = (typeof EXTRA_NOTE_CATEGORIES)[number];
export type NoteCategory = ShowSeries | ExtraNoteCategory | typeof NO_SHOW;
export const NOTE_CATEGORIES: readonly NoteCategory[] = [...SHOW_SERIES, ...EXTRA_NOTE_CATEGORIES, NO_SHOW];
export const isExtraNoteCategory = (v: unknown): v is ExtraNoteCategory =>
  typeof v === "string" && (EXTRA_NOTE_CATEGORIES as readonly string[]).includes(v);
export const isNoteCategory = (v: unknown): v is NoteCategory =>
  typeof v === "string" && (NOTE_CATEGORIES as readonly string[]).includes(v);

export const NOTE_MAX_LENGTH = 4000;

type ShowLike = Pick<Show, "id" | "name" | "type" | "series" | "performanceDate">;
type NoteLike = { showId: string | null; category?: ExtraNoteCategory | string | null };
export type NoteFilter = { kind: "category"; category: NoteCategory } | { kind: "show"; showId: string };

export function noteCategory(
  show: Pick<Show, "name" | "type" | "series"> | null | undefined,
  customCategory?: string | null,
): NoteCategory {
  if (show) return seriesOf(show);
  return isExtraNoteCategory(customCategory) ? customCategory : NO_SHOW;
}

/** 網址的 cat／show 轉成篩選條件；show 優先，不認得的分類當作沒有篩選。 */
export function parseNoteFilter(sp: { cat?: string | string[]; show?: string | string[] }): NoteFilter | null {
  const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v)?.trim() ?? "";
  const show = one(sp.show);
  if (show) return { kind: "show", showId: show };
  const cat = one(sp.cat);
  return isNoteCategory(cat) ? { kind: "category", category: cat } : null;
}

export function matchesNoteFilter(
  noteOrShowId: NoteLike | string | null,
  filter: NoteFilter | null,
  showsById: ReadonlyMap<string, ShowLike>,
): boolean {
  if (!filter) return true;
  const showId = typeof noteOrShowId === "object" && noteOrShowId !== null ? noteOrShowId.showId : noteOrShowId;
  const customCategory = typeof noteOrShowId === "object" && noteOrShowId !== null ? noteOrShowId.category : null;
  if (filter.kind === "show") return showId === filter.showId;
  const show = showId ? showsById.get(showId) : null;
  return noteCategory(show, customCategory) === filter.category;
}

export function filterNotes<T extends NoteLike>(notes: T[], filter: NoteFilter | null, showsById: ReadonlyMap<string, ShowLike>): T[] {
  return filter ? notes.filter((n) => matchesNoteFilter(n, filter, showsById)) : notes;
}

/** 這個篩選條件下，換到哪些演出仍會留在清單裡（給畫面判斷要不要立即移除卡片）。null＝沒有篩選。 */
export function matchingShowIds(filter: NoteFilter | null, shows: ShowLike[]): string[] | null {
  if (!filter) return null;
  if (filter.kind === "show") return [filter.showId];
  if (isExtraNoteCategory(filter.category) || filter.category === NO_SHOW) return [];
  return shows.filter((s) => noteCategory(s) === filter.category).map((s) => s.id);
}

export type CategoryOption = { category: NoteCategory; count: number };
export type ShowOption = { id: string; name: string; performanceDate: string | null; category: ShowSeries; count: number };

/** 分類（固定順序，含 0 則的）與「這份清單裡有筆記」的演出，各附筆數。演出依日期新到舊，沒日期的依名稱排最後。 */
export function noteFilterOptions(notes: NoteLike[], shows: ShowLike[]): { categories: CategoryOption[]; shows: ShowOption[] } {
  const byId = new Map(shows.map((s) => [s.id, s]));
  const perCategory = new Map<NoteCategory, number>();
  const perShow = new Map<string, number>();
  for (const n of notes) {
    const show = n.showId ? byId.get(n.showId) : undefined;
    const c = noteCategory(show, n.category);
    perCategory.set(c, (perCategory.get(c) ?? 0) + 1);
    if (show) perShow.set(show.id, (perShow.get(show.id) ?? 0) + 1);
  }
  const showOptions: ShowOption[] = [...perShow].map(([id, count]) => {
    const s = byId.get(id)!;
    return { id, name: s.name, performanceDate: s.performanceDate, category: seriesOf(s), count };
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

/** 筆記頁視圖：inbox = 未關聯演出（預設）、all = 全部未封存、archived = 已封存。 */
export type IdeasView = "inbox" | "all" | "archived";

export type NoteSort = "updated_desc" | "created_desc" | "created_asc";
export const NOTE_SORT_OPTIONS: readonly { value: NoteSort; label: string }[] = [
  { value: "updated_desc", label: "最近更新" },
  { value: "created_desc", label: "建立時間（新→舊）" },
  { value: "created_asc", label: "建立時間（舊→新）" },
];

export function parseNoteSort(raw: string | string[] | undefined): NoteSort {
  const v = (Array.isArray(raw) ? raw[0] : raw)?.trim();
  if (v === "created_desc" || v === "created_asc" || v === "updated_desc") return v;
  return "updated_desc";
}

export function sortNotes<T extends { createdAt: string; updatedAt?: string }>(notes: T[], sort: NoteSort): T[] {
  const copy = [...notes];
  const ts = (iso: string | undefined) => {
    if (!iso) return 0;
    const ms = Date.parse(iso);
    return Number.isNaN(ms) ? 0 : ms;
  };
  copy.sort((a, b) => {
    if (sort === "created_asc") return ts(a.createdAt) - ts(b.createdAt);
    if (sort === "created_desc") return ts(b.createdAt) - ts(a.createdAt);
    const diff = ts(b.updatedAt ?? b.createdAt) - ts(a.updatedAt ?? a.createdAt);
    return diff !== 0 ? diff : ts(b.createdAt) - ts(a.createdAt);
  });
  return copy;
}

/** 搜尋筆記標題與內文：以空白切分多關鍵字，不分大小寫，全部命中才符合。 */
export function matchesNoteQuery(text: string, query: string): boolean {
  const tokens = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (tokens.length === 0) return true;
  const hay = text.toLowerCase();
  return tokens.every((t) => hay.includes(t));
}

const MD_IMG_EXTRACT = /!\[[^\]]*\]\(((?:https?:\/\/|\/(?!\/))[^\s)]+)\)/;
const MD_IMG_STRIP_LINE = /^\s*!\[[^\]]*\]\(((?:https?:\/\/|\/(?!\/))[^\s)]+)\)\s*$/;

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
  thumbnail: string | null;
};

/** 把筆記文字與縮圖整理成 Keep 卡片預覽：拆出標題（# 開頭或簡短首行）、清理後內文與縮圖網址。 */
export function parseNoteCard(text: string, imageUrl?: string | null): NoteCardPreview {
  const explicitImg = imageUrl && SAFE_IMAGE_URL_RE.test(imageUrl.trim()) ? imageUrl.trim() : null;
  const mdImg = MD_IMG_EXTRACT.exec(text)?.[1] ?? null;
  const thumbnail = explicitImg ?? mdImg;

  const rawLines = text
    .replace(/\r\n?/g, "\n")
    .split("\n")
    .filter((l) => !MD_IMG_STRIP_LINE.test(l));

  const firstIdx = rawLines.findIndex((l) => l.trim().length > 0);
  if (firstIdx === -1) return { title: null, body: "", thumbnail };

  const firstRaw = rawLines[firstIdx].trim();
  const restRaw = rawLines.slice(firstIdx + 1);
  const restCleaned = restRaw
    .map((l) => l.trim())
    .filter((l) => l.length > 0 && !/^-{3,}$/.test(l))
    .map((l) => stripInlineMd(l.replace(/^>\s?/, "")));

  const isHeading = /^#{1,3}\s+/.test(firstRaw);
  const isShortLeadTitle =
    !isHeading &&
    restCleaned.length > 0 &&
    !/^[-*]\s+/.test(firstRaw) &&
    !/^\d{1,3}[.)]\s+/.test(firstRaw) &&
    !/^>\s?/.test(firstRaw) &&
    !/^https?:\/\//.test(firstRaw) &&
    [...stripInlineMd(firstRaw)].length <= 60;

  if (isHeading || isShortLeadTitle) {
    return {
      title: stripInlineMd(firstRaw),
      body: restCleaned.join("\n"),
      thumbnail,
    };
  }

  return {
    title: null,
    body: [stripInlineMd(firstRaw.replace(/^>\s?/, "")), ...restCleaned].join("\n"),
    thumbnail,
  };
}

/** 筆記頁網址：v（分頁，預設未關聯演出不寫 v）、show／cat（篩選）、sort（排序）、q（搜尋）。 */
export function ideasHref(o: {
  view?: IdeasView;
  filter?: NoteFilter | null;
  sort?: NoteSort;
  q?: string;
  pick?: boolean;
} = {}): string {
  const q = new URLSearchParams();
  if (o.view === "archived") q.set("v", "archived");
  else if (o.view === "all" && !o.filter) q.set("v", "all");
  if (o.filter?.kind === "show") q.set("show", o.filter.showId);
  else if (o.filter?.kind === "category") q.set("cat", o.filter.category);
  if (o.sort && o.sort !== "updated_desc") q.set("sort", o.sort);
  if (o.q?.trim()) q.set("q", o.q.trim());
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

export function validateNoteImageUrl(raw: unknown): { ok: true; value: string | null } | { ok: false; error: string } {
  const value = typeof raw === "string" ? raw.trim() : "";
  if (!value) return { ok: true, value: null };
  if (!SAFE_IMAGE_URL_RE.test(value)) return { ok: false, error: "圖片網址需以 https://、http:// 或 / 開頭" };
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
