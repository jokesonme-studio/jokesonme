// 最後更新：2026-12-14 15:30（台北時間）
// 誰幫忙的：看笑小柏 worker（Claude Opus 5.5）
// 修改摘要：新增：/api/notes/autosave 的處理邏輯（從 route 抽出來方便單元測試）：同站檢查（Sec-Fetch-Site，沒有時比對 Origin 與 host）、Content-Type 嚴格比對 application/json、帳號比對（userId 不符回 401）、權限 403、演出／分類輸入錯誤回 400、500 不透出資料庫錯誤。
//
// spec idea-library「Note autosave API」。登入資訊、寫入與 revalidate 都由 route 注入。
import { checkAccess, type SessionUser } from "./auth/access.ts";
import type { Actor } from "./supabase.ts";
import type { AutosaveInput, AutosaveOutcome } from "./ideas.ts";
import { isExtraNoteCategory, validateNoteText } from "./note-filter.ts";

export const AUTOSAVE_MESSAGES = {
  crossSite: "不接受跨站請求",
  badFormat: "格式不對",
  signedOut: "登入已過期，請重新整理頁面後再試（內容已暫存在這台裝置）",
  accountChanged: "登入的帳號換了，請重新整理（內容已暫存在這台裝置）",
  forbidden: "你沒有筆記頁的權限",
  badCategory: "分類名稱不對，請重新選一次分類",
  showAndCategory: "演出筆記不能同時指定分類",
  gone: "這則筆記已不存在",
  archived: "這則筆記已封存，要編輯請先到「已封存」還原",
  conflict: "這則筆記剛在別處被修改",
  server: "儲存失敗，稍後會自動重試",
} as const;

export type AutosaveApiDeps = {
  getUser: () => Promise<SessionUser | null>;
  save: (actor: Actor, userId: string, input: AutosaveInput) => Promise<AutosaveOutcome>;
  revalidate: () => void;
  logError?: (err: unknown) => void;
};

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" } });

/** 只收同站請求：有 Sec-Fetch-Site 就要是 same-origin／none；舊瀏覽器沒有這個標頭時，有 Origin 就要跟 host 相同。 */
export function isSameSiteRequest(request: Request): boolean {
  const site = request.headers.get("sec-fetch-site");
  if (site) return site === "same-origin" || site === "none";
  const origin = request.headers.get("origin");
  if (!origin) return true; // 沒有 Origin 的多半不是瀏覽器跨站送出（瀏覽器跨站 POST 一定帶 Origin）
  let originHost: string;
  try {
    originHost = new URL(origin).host;
  } catch {
    return false;
  }
  const hosts = [request.headers.get("x-forwarded-host"), request.headers.get("host"), new URL(request.url).host]
    .flatMap((h) => (h ? h.split(",").map((x) => x.trim()) : []))
    .filter(Boolean);
  return hosts.includes(originHost);
}

/** Content-Type 的 MIME 本體要剛好是 application/json（text/plain; x=application/json 這種不算）。 */
export function isJsonContentType(value: string | null): boolean {
  return (value ?? "").split(";")[0].trim().toLowerCase() === "application/json";
}

export async function handleAutosave(request: Request, deps: AutosaveApiDeps): Promise<Response> {
  if (!isSameSiteRequest(request)) return json(403, { error: AUTOSAVE_MESSAGES.crossSite });
  if (!isJsonContentType(request.headers.get("content-type"))) return json(415, { error: AUTOSAVE_MESSAGES.badFormat });
  const user = await deps.getUser();
  if (!user) return json(401, { error: AUTOSAVE_MESSAGES.signedOut });
  const access = checkAccess(user, "ideas");
  if (!access.ok) return access.status === 403 ? json(403, { error: AUTOSAVE_MESSAGES.forbidden }) : json(401, { error: AUTOSAVE_MESSAGES.signedOut });

  let body: Record<string, unknown>;
  try {
    const parsed: unknown = await request.json();
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return json(400, { error: AUTOSAVE_MESSAGES.badFormat });
    body = parsed as Record<string, unknown>;
  } catch {
    return json(400, { error: AUTOSAVE_MESSAGES.badFormat });
  }
  // 表單開著時另一個分頁換了帳號：不用新帳號的身分寫入（缺少 userId 也一樣擋）
  if (typeof body.userId !== "string" || body.userId !== user.id) return json(401, { error: AUTOSAVE_MESSAGES.accountChanged });

  const text = validateNoteText(body.text);
  if (!text.ok) return json(400, { error: text.error });
  const s = (k: string) => (typeof body[k] === "string" && (body[k] as string).trim() ? (body[k] as string).trim() : null);
  const showId = s("showId");
  const rawCategory = body.category === null || body.category === undefined || body.category === "" ? null : body.category;
  if (rawCategory !== null && !isExtraNoteCategory(rawCategory)) return json(400, { error: AUTOSAVE_MESSAGES.badCategory });
  const setScope = body.setScope !== false;
  if (setScope && showId && rawCategory) return json(400, { error: AUTOSAVE_MESSAGES.showAndCategory });

  try {
    const out = await deps.save(`user:${user.id}`, user.id, {
      id: s("id"),
      newId: s("newId"),
      text: text.value,
      setScope,
      showId,
      category: rawCategory,
      baseUpdatedAt: s("baseUpdatedAt"),
      force: body.force === true,
    });
    if (!out.ok) {
      if (out.kind === "gone") return json(404, { error: out.archived ? AUTOSAVE_MESSAGES.archived : AUTOSAVE_MESSAGES.gone });
      if (out.kind === "invalid") return json(400, { error: out.error });
      return json(409, { error: AUTOSAVE_MESSAGES.conflict, current: out.current });
    }
    deps.revalidate();
    return json(200, out);
  } catch (e) {
    (deps.logError ?? ((err: unknown) => console.error("[notes/autosave] save failed", err)))(e);
    return json(500, { error: AUTOSAVE_MESSAGES.server });
  }
}
