// 最後更新：2026-12-14 15:40（台北時間）
// 誰幫忙的：看笑小柏 worker（Claude Opus 5.5）
// 修改摘要：新增 parseCreateNoteTarget：create_note 可以指定 category（看笑營運或自訂分類），和 show 互斥、不認得的分類回中文錯誤。第三輪：分類改成演出筆記／看笑營運／未分類筆記，場次多帶演出類別（series），筆記網址改用 cat／show／archived=1 新參數。
//
// spec claude-ticket-tools「Note API」。純函式。
import type { Idea } from "../ideas.ts";
import { seriesOf, type Show } from "../shows.ts";
import { isReminderNote } from "../templates.ts";
import { ideasHref, noteCategory, noteCategoryError, noteExcerpt, OTHER_NOTES, SHOW_NOTES } from "../note-filter.ts";

type ShowLike = Pick<Show, "id" | "name" | "type" | "series" | "performanceDate">;

/** 筆記頁網址：有演出就篩到那一場；沒演出就篩它的分類（看笑營運或未分類筆記）；已封存的加 archived=1。 */
export function noteUrl(origin: string, idea: Pick<Idea, "showId" | "archivedAt"> & { id?: string; category?: Idea["category"] }): string {
  if (idea.id && !idea.archivedAt && isReminderNote({ id: idea.id, showId: idea.showId })) return `${origin}/shows/${idea.showId}`; // 提醒筆記不在筆記頁
  const filter = idea.showId
    ? ({ kind: "show", showId: idea.showId } as const)
    : ({ kind: "category", category: noteCategory(null, idea.category) } as const);
  return `${origin}${ideasHref({ filter, archived: !!idea.archivedAt })}`;
}

function base(idea: Idea, showsById: ReadonlyMap<string, ShowLike>, name: (id: string | null) => string) {
  const show = idea.showId ? showsById.get(idea.showId) : undefined;
  return {
    id: idea.id,
    author: name(idea.authorUserId),
    createdAt: idea.source?.sentAt ?? idea.createdAt,
    category: noteCategory(idea.showId, idea.category),
    show: show ? { id: show.id, name: show.name, performanceDate: show.performanceDate, series: seriesOf(show) } : null,
    viaLine: !!idea.source,
  };
}

export function noteSummary(idea: Idea, showsById: ReadonlyMap<string, ShowLike>, name: (id: string | null) => string) {
  return { ...base(idea, showsById, name), excerpt: noteExcerpt(idea.text) };
}

export function noteDetail(idea: Idea, showsById: ReadonlyMap<string, ShowLike>, name: (id: string | null) => string, origin: string) {
  return { ...base(idea, showsById, name), text: idea.text, archived: !!idea.archivedAt, url: noteUrl(origin, idea) };
}

export const CREATE_NOTE_SHOW_AND_CATEGORY_ERROR =
  "show 和 category 只能擇一：演出筆記用 show 指定場次；看笑營運或自訂分類用 category，不要同時帶 show";
export const CREATE_NOTE_SHOW_CATEGORY_ERROR = "要新增演出筆記請用 show 指定場次，category 不用帶";

/**
 * POST /api/claude/notes 的 show／category（spec claude-ticket-tools「Note API」）：
 * - 只帶 show＝掛到那場演出；只帶 category（看笑營運或自訂分類）＝那個分類、不掛演出；都不帶或 category＝未分類筆記＝未分類。
 * - 同時帶 show 和分類、category 是「演出筆記」、或不認得的分類都回 400 的中文說明。
 * known：目前所有的分類（含看笑營運）。
 */
export function parseCreateNoteTarget(
  body: { show?: unknown; category?: unknown },
  known: readonly string[],
): { ok: true; showInput: string; category: string | null } | { ok: false; error: string } {
  const showInput = typeof body.show === "string" ? body.show.trim() : "";
  if (body.category !== undefined && body.category !== null && typeof body.category !== "string") return { ok: false, error: noteCategoryError(known) };
  const raw = typeof body.category === "string" ? body.category.trim() : "";
  if (!raw || raw === OTHER_NOTES || raw === "未分演出") {
    return { ok: true, showInput, category: null };
  }
  if (raw === SHOW_NOTES) return { ok: false, error: showInput ? CREATE_NOTE_SHOW_AND_CATEGORY_ERROR : CREATE_NOTE_SHOW_CATEGORY_ERROR };
  if (showInput) return { ok: false, error: CREATE_NOTE_SHOW_AND_CATEGORY_ERROR };
  if (!known.includes(raw)) return { ok: false, error: `找不到分類「${raw}」。${noteCategoryError(known)}` };
  return { ok: true, showInput, category: raw };
}
