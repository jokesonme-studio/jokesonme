// 最後更新：2026-12-14 15:40（台北時間）
// 誰幫忙的：看笑小柏 worker（Claude Opus 5.5）
// 修改摘要：自訂分類：GET 的 categories 動態列出所有分類（含自訂）、可依自訂分類篩選；POST 可帶 category（看笑營運或自訂分類，和 show 互斥）。第三輪：category 改收演出筆記／看笑營運／未分類筆記，舊值（演出類別、未分演出）照樣可用。
//
// spec claude-ticket-tools「Note API」。金鑰驗證沿用 withClaudeUser，另外要有筆記頁（ideas）權限。
import { revalidatePath } from "next/cache";
import { fail, json, readJson, withClaudeUser } from "@/lib/claude/http";
import { noteDetail, noteSummary, parseCreateNoteTarget } from "@/lib/claude/notes";
import { insertIdea, listIdeas, listNoteCategories } from "@/lib/ideas";
import {
  filterNotes, noteCategoryError, parseCategoryInput, noteFilterOptions, resolveShow, showNotFound, validateNoteText, type NoteFilter,
} from "@/lib/note-filter";
import { listPerformances } from "@/lib/shows";
import { isReminderNote } from "@/lib/templates";
import { listUsers, nameMap } from "@/lib/todos";

export async function GET(request: Request): Promise<Response> {
  return withClaudeUser(request, async (u) => {
    const sp = new URL(request.url).searchParams;
    const actor = `user:${u.id}` as const;
    const [all, shows, users, known] = await Promise.all([
      listIdeas(actor, { archived: sp.get("archived") === "1" }), listPerformances(actor), listUsers(actor), listNoteCategories(actor),
    ]);
    let filter: NoteFilter | null = null;
    const showInput = (sp.get("show") ?? "").trim();
    const catInput = (sp.get("category") ?? "").trim();
    if (showInput) {
      const s = resolveShow(shows, showInput);
      if (!s) return fail(400, showNotFound(showInput));
      filter = { kind: "show", showId: s.id };
    } else if (catInput) {
      // 新值：演出筆記／看笑營運／自訂分類／未分類筆記；舊外掛的看我笑話等演出類別只篩那類演出，未分演出＝未分類筆記
      const parsed = parseCategoryInput(catInput, known);
      if (!parsed) return fail(400, noteCategoryError(known));
      filter = parsed.filter;
    }
    const ideas = filter?.kind === "show" ? all : all.filter((i) => !isReminderNote(i)); // 提醒筆記只在指定那場時列出
    const showsById = new Map(shows.map((s) => [s.id, s]));
    const names = nameMap(users);
    const name = (id: string | null) => (id ? (names.get(id) ?? "成員") : "成員");
    const options = noteFilterOptions(ideas, shows, known);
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
    const [shows, known] = await Promise.all([listPerformances(actor), listNoteCategories(actor)]);
    // show 與 category（看笑營運或自訂分類）只能擇一；都不帶＝未分類筆記
    const target = parseCreateNoteTarget(body, known);
    if (!target.ok) return fail(400, target.error);
    const showInput = target.showInput;
    const show = showInput ? resolveShow(shows, showInput) : null;
    if (showInput && !show) return fail(400, showNotFound(showInput));
    const idea = await insertIdea(actor, { text: text.value, authorUserId: u.id, showId: show?.id ?? null, category: show ? null : target.category });
    revalidatePath("/ideas");
    revalidatePath("/shows");
    if (show) revalidatePath(`/shows/${show.id}`);
    const d = noteDetail(idea, new Map(shows.map((s) => [s.id, s])), () => u.name, new URL(request.url).origin);
    return json({ id: d.id, url: d.url, category: d.category, show: d.show }, 201);
  }, "ideas");
}
