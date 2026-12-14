// 最後更新：2026-12-13 16:35（台北時間）
// 誰幫忙的：Claude Code（Claude Opus 5.5）
// 修改摘要：新增：Claude 讀一則筆記的完整內容（含分類、場次、作者、網址）。
//
// spec claude-ticket-tools「Note API」。
import { fail, json, withClaudeUser } from "@/lib/claude/http";
import { noteDetail } from "@/lib/claude/notes";
import { getIdea } from "@/lib/ideas";
import { listPerformances } from "@/lib/shows";
import { listUsers, nameMap } from "@/lib/todos";

export async function GET(request: Request, ctx: RouteContext<"/api/claude/notes/[id]">): Promise<Response> {
  return withClaudeUser(request, async (u) => {
    const { id } = await ctx.params;
    const actor = `user:${u.id}` as const;
    const idea = await getIdea(actor, id);
    if (!idea) return fail(404, "找不到這則筆記");
    const [shows, users] = await Promise.all([listPerformances(actor), listUsers(actor)]);
    const names = nameMap(users);
    const name = (uid: string | null) => (uid ? (names.get(uid) ?? "成員") : "成員");
    return json({ note: noteDetail(idea, new Map(shows.map((s) => [s.id, s])), name, new URL(request.url).origin) });
  }, "ideas");
}
