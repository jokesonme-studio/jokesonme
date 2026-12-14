// 最後更新：2026-12-14 08:58（台北時間）
// 誰幫忙的：OpenBot／Claude Opus 5.5
// 修改摘要：第三輪：分類改成演出筆記／看笑營運／未分類筆記，場次多帶演出類別（series），筆記網址改用 cat／show／archived=1 新參數。
//
// spec claude-ticket-tools「Note API」。純函式。
import type { Idea } from "../ideas.ts";
import { seriesOf, type Show } from "../shows.ts";
import { ideasHref, noteCategory, noteExcerpt } from "../note-filter.ts";

type ShowLike = Pick<Show, "id" | "name" | "type" | "series" | "performanceDate">;

/** 筆記頁網址：有演出就篩到那一場；沒演出就篩它的分類（看笑營運或未分類筆記）；已封存的加 archived=1。 */
export function noteUrl(origin: string, idea: Pick<Idea, "showId" | "archivedAt"> & { category?: Idea["category"] }): string {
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
