// 最後更新：2026-12-14 09:00（台北時間）
// 誰幫忙的：OpenBot／Claude Opus 5.5
// 修改摘要：第三輪：category 改收演出筆記／看笑營運／未分類筆記，舊值（演出類別、未分演出）照樣可用。
//
// spec claude-ticket-tools「Note API」。金鑰驗證沿用 withClaudeUser，另外要有筆記頁（ideas）權限。
import { revalidatePath } from "next/cache";
import { fail, json, readJson, str, withClaudeUser } from "@/lib/claude/http";
import { noteDetail, noteSummary } from "@/lib/claude/notes";
import { insertIdea, listIdeas } from "@/lib/ideas";
import {
  filterNotes, NOTE_CATEGORY_ERROR, parseCategoryInput, noteFilterOptions, resolveShow, showNotFound, validateNoteText, type NoteFilter,
} from "@/lib/note-filter";
import { listPerformances } from "@/lib/shows";
import { listUsers, nameMap } from "@/lib/todos";

export async function GET(request: Request): Promise<Response> {
  return withClaudeUser(request, async (u) => {
    const sp = new URL(request.url).searchParams;
    const actor = `user:${u.id}` as const;
    const [ideas, shows, users] = await Promise.all([listIdeas(actor, { archived: sp.get("archived") === "1" }), listPerformances(actor), listUsers(actor)]);
    let filter: NoteFilter | null = null;
    const showInput = (sp.get("show") ?? "").trim();
    const catInput = (sp.get("category") ?? "").trim();
    if (showInput) {
      const s = resolveShow(shows, showInput);
      if (!s) return fail(400, showNotFound(showInput));
      filter = { kind: "show", showId: s.id };
    } else if (catInput) {
      // 新值：演出筆記／看笑營運／未分類筆記；舊外掛的看我笑話等演出類別只篩那類演出，未分演出＝未分類筆記
      const parsed = parseCategoryInput(catInput);
      if (!parsed) return fail(400, NOTE_CATEGORY_ERROR);
      filter = parsed.filter;
    }
    const showsById = new Map(shows.map((s) => [s.id, s]));
    const names = nameMap(users);
    const name = (id: string | null) => (id ? (names.get(id) ?? "成員") : "成員");
    const options = noteFilterOptions(ideas, shows);
    return json({
      notes: filterNotes(ideas, filter, showsById).map((i) => noteSummary(i, showsById, name)),
      categories: options.categories,
      shows: options.shows,
    });
  }, "ideas");
}

export async function POST(request: Request): Promise<Response> {
  return withClaudeUser(request, async (u) => {
    const body = await readJson(request);
    const text = validateNoteText(body.text);
    if (!text.ok) return fail(400, text.error);
    const actor = `user:${u.id}` as const;
    const shows = await listPerformances(actor);
    const showInput = str(body.show).trim();
    const show = showInput ? resolveShow(shows, showInput) : null;
    if (showInput && !show) return fail(400, showNotFound(showInput));
    const idea = await insertIdea(actor, { text: text.value, authorUserId: u.id, showId: show?.id ?? null });
    revalidatePath("/ideas");
    revalidatePath("/shows");
    if (show) revalidatePath(`/shows/${show.id}`);
    const d = noteDetail(idea, new Map(shows.map((s) => [s.id, s])), () => u.name, new URL(request.url).origin);
    return json({ id: d.id, url: d.url, category: d.category, show: d.show }, 201);
  }, "ideas");
}
