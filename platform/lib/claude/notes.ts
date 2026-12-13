// 最後更新：2026-12-14 07:53（台北時間）
// 誰幫忙的：看笑小柏 worker（Antigravity）
// 修改摘要：分類與筆記網址支援非演出分類（廠商資訊／看我笑話營運）。
//
// spec claude-ticket-tools「Note API」。純函式。
import type { Idea } from "../ideas.ts";
import type { Show } from "../shows.ts";
import { noteCategory, noteExcerpt } from "../note-filter.ts";

type ShowLike = Pick<Show, "id" | "name" | "type" | "series" | "performanceDate">;

/** 筆記頁網址：有演出就直接篩到那一場；有非演出分類就篩該分類；已封存的開「已封存」。 */
export function noteUrl(origin: string, idea: Pick<Idea, "showId" | "archivedAt"> & { category?: Idea["category"] }): string {
  const sp = new URLSearchParams();
  if (idea.archivedAt) sp.set("v", "archived");
  if (idea.showId) sp.set("show", idea.showId);
  else if (idea.category) sp.set("cat", idea.category);
  return `${origin}/ideas${sp.size ? `?${sp}` : ""}`;
}

function base(idea: Idea, showsById: ReadonlyMap<string, ShowLike>, name: (id: string | null) => string) {
  const show = idea.showId ? showsById.get(idea.showId) : undefined;
  return {
    id: idea.id,
    author: name(idea.authorUserId),
    createdAt: idea.source?.sentAt ?? idea.createdAt,
    category: noteCategory(show, idea.category),
    show: show ? { id: show.id, name: show.name, performanceDate: show.performanceDate } : null,
    viaLine: !!idea.source,
  };
}

export function noteSummary(idea: Idea, showsById: ReadonlyMap<string, ShowLike>, name: (id: string | null) => string) {
  return { ...base(idea, showsById, name), excerpt: noteExcerpt(idea.text) };
}

export function noteDetail(idea: Idea, showsById: ReadonlyMap<string, ShowLike>, name: (id: string | null) => string, origin: string) {
  return { ...base(idea, showsById, name), text: idea.text, archived: !!idea.archivedAt, url: noteUrl(origin, idea) };
}
