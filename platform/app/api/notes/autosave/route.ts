// 最後更新：2026-12-14 10:35（台北時間）
// 誰幫忙的：OpenBot／Claude Opus 5.5
// 修改摘要：第八輪新增：筆記頁自動儲存 API（網頁登入 cookie；用瀏覽器先產生的 newId 建立、重送不重複；之後依 id 更新，updated_at 不符回 409 衝突）。
//
// spec idea-library。用 route 而不是 server action：關分頁／離開頁面時要能用 fetch keepalive 送出最後內容。
// 只收同站請求（JSON content-type 跨站必須先 preflight，這裡不開 CORS；另外擋 Sec-Fetch-Site 是 cross-site 的請求）。
import { revalidatePath } from "next/cache";
import { getCurrentUser } from "@/lib/auth/current";
import { checkAccess } from "@/lib/auth/access";
import { autosaveIdea } from "@/lib/ideas";
import { isExtraNoteCategory, validateNoteText } from "@/lib/note-filter";

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" } });

export async function POST(request: Request): Promise<Response> {
  const site = request.headers.get("sec-fetch-site");
  if (site && site !== "same-origin" && site !== "none") return json(403, { error: "不接受跨站請求" });
  if (!(request.headers.get("content-type") ?? "").includes("application/json")) return json(415, { error: "格式不對" });
  const user = await getCurrentUser();
  const access = checkAccess(user, "ideas");
  if (!access.ok || !user) return json(401, { error: "登入已過期，請重新整理頁面後再試（內容已暫存在這台裝置）" });

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return json(400, { error: "格式不對" });
  }
  const text = validateNoteText(body.text);
  if (!text.ok) return json(400, { error: text.error });
  const s = (k: string) => (typeof body[k] === "string" && (body[k] as string).trim() ? (body[k] as string).trim() : null);
  const actor = `user:${user.id}` as const;
  try {
    const out = await autosaveIdea(actor, user.id, {
      id: s("id"),
      newId: s("newId"),
      text: text.value,
      setScope: body.setScope !== false,
      showId: s("showId"),
      category: isExtraNoteCategory(body.category) ? body.category : null,
      baseUpdatedAt: s("baseUpdatedAt"),
      force: body.force === true,
    });
    if (!out.ok && out.kind === "gone") return json(404, { error: "這則筆記已不存在" });
    if (!out.ok) return json(409, { error: "這則筆記剛在別處被修改", current: out.current });
    revalidatePath("/ideas");
    revalidatePath("/shows", "layout");
    return json(200, out);
  } catch (e) {
    return json(500, { error: e instanceof Error ? e.message : "儲存失敗" });
  }
}
