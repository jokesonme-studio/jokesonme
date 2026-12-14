// 最後更新：2026-12-14 14:15（台北時間）
// 誰幫忙的：看笑小柏 worker（Claude Opus 5.5）
// 修改摘要：自訂分類：新增 listNoteCategories／createNoteCategory（分類表 idea_categories，同名就直接沿用），自動儲存與新增會先確認分類存在、和演出互斥。審查補修：autosaveIdea 驗證 showId 必須是演出、23503／23514 改回 invalid；newId 撞 id 不再強制覆蓋（只有自己建立且建立後沒改過才更新）；已封存的筆記不能改（回 gone）。
//
// 靈感（spec: idea-library）。群組「#」指令與網頁都會建立；可指派到演出、分類、封存。
import type { SupabaseClient } from "@supabase/supabase-js";
import { db, type Actor } from "./supabase.ts";
import { isExtraNoteCategory, validateCategoryName, type ExtraNoteCategory } from "./note-filter.ts";

export type Idea = {
  id: string;
  text: string;
  authorUserId: string | null;
  showId: string | null;
  category: ExtraNoteCategory | null;
  createdAt: string;
  updatedAt: string;
  archivedAt: string | null;
  source: { userId: string; sentAt: string } | null;
};

type Row = {
  id: string;
  text: string;
  author_user_id: string | null;
  show_id: string | null;
  category: string | null;
  created_at: string;
  updated_at: string;
  archived_at: string | null;
  line_messages: { user_id: string; sent_at: string } | null;
};

const COLUMNS = "id, text, author_user_id, show_id, category, created_at, updated_at, archived_at, line_messages(user_id, sent_at)";
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function toIdea(r: Row): Idea {
  return {
    id: r.id,
    text: r.text,
    authorUserId: r.author_user_id,
    showId: r.show_id,
    category: isExtraNoteCategory(r.category) ? r.category : null,
    createdAt: r.created_at,
    updatedAt: r.updated_at ?? r.created_at,
    archivedAt: r.archived_at,
    source: r.line_messages ? { userId: r.line_messages.user_id, sentAt: r.line_messages.sent_at } : null,
  };
}

export async function listIdeas(actor: Actor, filter: { showId?: string; library?: boolean; archived?: boolean }): Promise<Idea[]> {
  let q = db(actor).from("ideas").select(COLUMNS).order("updated_at", { ascending: false }).order("created_at", { ascending: false });
  if (filter.showId) q = q.eq("show_id", filter.showId);
  if (filter.library) q = q.is("show_id", null);
  q = filter.archived ? q.not("archived_at", "is", null) : q.is("archived_at", null);
  const { data, error } = await q.returns<Row[]>();
  if (error) throw new Error(`list ideas: ${error.message}`);
  return (data ?? []).map(toIdea);
}

/** 單則（含已封存）；id 不是 uuid 或找不到都回 null。 */
export async function getIdea(actor: Actor, id: string): Promise<Idea | null> {
  if (!UUID_RE.test(id)) return null;
  return getIdeaWith(db(actor), id);
}

/** 新增一則；text 要先檢查過（validateNoteText），showId 要是存在的演出。 */
export async function insertIdea(
  actor: Actor,
  input: { text: string; authorUserId: string; showId: string | null; category?: ExtraNoteCategory | null },
): Promise<Idea> {
  const category = input.showId ? null : (input.category ?? null);
  const { data, error } = await db(actor)
    .from("ideas")
    .insert({
      text: input.text,
      author_user_id: input.authorUserId,
      show_id: input.showId,
      category,
    })
    .select(COLUMNS)
    .single<Row>();
  if (error) throw new Error(`insert idea: ${error.message}`);
  return toIdea(data);
}

export type AutosaveInput = {
  id: string | null;
  newId: string | null;
  text: string;
  setScope: boolean;
  showId: string | null;
  category: ExtraNoteCategory | null;
  baseUpdatedAt: string | null;
  force: boolean;
};

export type AutosaveOutcome =
  | { ok: true; id: string; updatedAt: string; createdAt: string; created: boolean; showId: string | null; category: ExtraNoteCategory | null }
  | { ok: false; kind: "conflict"; current: { text: string; updatedAt: string } }
  | { ok: false; kind: "gone"; archived: boolean }
  /** 不會因為重試就成功的輸入錯誤（例如演出不存在、資料庫 check 擋下）：網頁收到 400 就停止重試、草稿留著。 */
  | { ok: false; kind: "invalid"; error: string };

export const SHOW_NOT_FOUND_ERROR = "找不到這場演出";
export const CATEGORY_NOT_FOUND_ERROR = "找不到這個分類，請重新整理後再選一次";
export const SHOW_AND_CATEGORY_ERROR = "演出筆記不能同時指定分類：要掛演出就不要選分類，要分類就不要選演出";
const INVALID_SAVE_ERROR = "這則筆記的內容或分類不符合規則，沒有存成功";

/** 自動儲存用到的 Supabase client 最小介面（測試注入假的）。 */
export type IdeasClient = { from: SupabaseClient["from"] };

async function getIdeaWith(client: IdeasClient, id: string): Promise<Idea | null> {
  if (!UUID_RE.test(id)) return null;
  const { data, error } = await client.from("ideas").select(COLUMNS).eq("id", id).maybeSingle<Row>();
  if (error) throw new Error(`get idea: ${error.message}`);
  return data ? toIdea(data) : null;
}

/** showId 要是存在的演出（kind=performance，排除 ledger；與 Claude API 的 listPerformances 規則一致）。 */
async function isPerformanceShow(client: IdeasClient, showId: string): Promise<boolean> {
  if (!UUID_RE.test(showId)) return false;
  const { data, error } = await client.from("shows").select("id").eq("id", showId).eq("kind", "performance").maybeSingle<{ id: string }>();
  if (error) throw new Error(`check show: ${error.message}`);
  return !!data;
}

async function categoryExists(client: IdeasClient, name: string): Promise<boolean> {
  const { data, error } = await client.from("idea_categories").select("name").eq("name", name).maybeSingle<{ name: string }>();
  if (error) throw new Error(`check category: ${error.message}`);
  return !!data;
}

/** 23503（演出或分類外鍵不存在）／23514（check 擋下）是輸入問題，不是伺服器暫時錯誤。 */
function invalidFromDbError(code: string | undefined, message = ""): AutosaveOutcome | null {
  if (code === "23503") return { ok: false, kind: "invalid", error: /categor/.test(message) ? CATEGORY_NOT_FOUND_ERROR : SHOW_NOT_FOUND_ERROR };
  if (code === "23514") return { ok: false, kind: "invalid", error: INVALID_SAVE_ERROR };
  return null;
}

/**
 * 網頁自動儲存（spec idea-library）：id 空＝建立一則；有 id＝更新內容（setScope 才改分類）。
 * 更新時若帶 baseUpdatedAt 且不是 force，只有資料庫的 updated_at 還等於它才寫入；
 * 不相等代表別處（另一個分頁）剛改過，回 conflict，不覆蓋。updated_at 由資料庫 trigger 照常更新。
 * 已封存的筆記不能改（回 gone）；showId 不是演出回 invalid。
 * text 要先檢查過（validateNoteText）。LINE /筆記與 Claude 外掛只會新增，不會跟這裡互相覆蓋。
 */
export async function autosaveIdea(actor: Actor, authorUserId: string, input: AutosaveInput): Promise<AutosaveOutcome> {
  return autosaveIdeaWith(db(actor), authorUserId, input);
}

export async function autosaveIdeaWith(client: IdeasClient, authorUserId: string, input: AutosaveInput): Promise<AutosaveOutcome> {
  const scoped = input.setScope || !input.id;
  const showId = scoped ? input.showId : null;
  const category = scoped ? (input.category ?? null) : null;
  if (showId && category) return { ok: false, kind: "invalid", error: SHOW_AND_CATEGORY_ERROR };
  if (showId && !(await isPerformanceShow(client, showId))) return { ok: false, kind: "invalid", error: SHOW_NOT_FOUND_ERROR };
  if (category && !(isExtraNoteCategory(category) && (await categoryExists(client, category)))) {
    return { ok: false, kind: "invalid", error: CATEGORY_NOT_FOUND_ERROR };
  }
  if (!input.id) {
    const newId = input.newId && UUID_RE.test(input.newId) ? input.newId : undefined;
    const ins = await client
      .from("ideas")
      .insert({ ...(newId ? { id: newId } : {}), text: input.text, author_user_id: authorUserId, show_id: showId, category })
      .select(COLUMNS)
      .single<Row>();
    if (!ins.error) {
      const idea = toIdea(ins.data);
      return { ok: true, id: idea.id, updatedAt: idea.updatedAt, createdAt: idea.createdAt, created: true, showId: idea.showId, category: idea.category };
    }
    const invalid = invalidFromDbError(ins.error.code, ins.error.message);
    if (invalid) return invalid;
    if (ins.error.code !== "23505" || !newId) throw new Error(`insert idea: ${ins.error.message}`);
    // 同一個 newId 已經存在：只有「自己建立、還沒封存、建立後沒被改過」才當成同一次建立的重送，改成更新那一則；
    // 其他情況（別人的筆記、已封存、建立後別處改過）一律不覆蓋。
    const existing = await getIdeaWith(client, newId);
    if (!existing) throw new Error(`insert idea: ${ins.error.message}`);
    if (existing.archivedAt) return { ok: false, kind: "gone", archived: true };
    if (existing.authorUserId !== authorUserId) {
      return { ok: false, kind: "conflict", current: { text: existing.text, updatedAt: existing.updatedAt } };
    }
    return autosaveIdeaWith(client, authorUserId, { ...input, id: newId, newId: null, baseUpdatedAt: existing.createdAt, force: false });
  }
  if (!UUID_RE.test(input.id)) return { ok: false, kind: "gone", archived: false };
  const patch: Record<string, string | null> = { text: input.text };
  if (input.setScope) {
    patch.show_id = showId;
    patch.category = category;
  }
  let q = client.from("ideas").update(patch).eq("id", input.id).is("archived_at", null);
  if (input.baseUpdatedAt && !input.force) q = q.eq("updated_at", input.baseUpdatedAt);
  const { data, error } = await q.select("id, updated_at, created_at, show_id, category").returns<{ id: string; updated_at: string; created_at: string; show_id: string | null; category: string | null }[]>();
  if (error) {
    const invalid = invalidFromDbError(error.code, error.message);
    if (invalid) return invalid;
    throw new Error(`autosave idea: ${error.message}`);
  }
  const row = data?.[0];
  if (row) {
    return {
      ok: true, id: row.id, updatedAt: row.updated_at, createdAt: row.created_at, created: false,
      showId: row.show_id, category: isExtraNoteCategory(row.category) ? row.category : null,
    };
  }
  const current = await getIdeaWith(client, input.id);
  if (!current) return { ok: false, kind: "gone", archived: false };
  if (current.archivedAt) return { ok: false, kind: "gone", archived: true };
  return { ok: false, kind: "conflict", current: { text: current.text, updatedAt: current.updatedAt } };
}

/** 自訂分類（含看笑營運），依建立順序；看笑營運是種子，所以一定在最前面。 */
export async function listNoteCategories(actor: Actor): Promise<string[]> {
  return listNoteCategoriesWith(db(actor));
}

export async function listNoteCategoriesWith(client: IdeasClient): Promise<string[]> {
  const { data, error } = await client.from("idea_categories").select("name, created_at").order("created_at", { ascending: true }).order("name", { ascending: true }).returns<{ name: string }[]>();
  if (error) throw new Error(`list idea categories: ${error.message}`);
  return (data ?? []).map((r) => r.name);
}

export type CreateCategoryOutcome = { ok: true; name: string; created: boolean } | { ok: false; error: string };

/**
 * 新增自訂分類（所有有筆記頁權限的成員都可以）。名稱先過 validateCategoryName；
 * 同名的分類已經存在就直接沿用（created=false），不會報錯，讓畫面直接選取它。
 */
export async function createNoteCategory(actor: Actor, raw: unknown): Promise<CreateCategoryOutcome> {
  return createNoteCategoryWith(db(actor), actor, raw);
}

export async function createNoteCategoryWith(client: IdeasClient, actor: Actor, raw: unknown): Promise<CreateCategoryOutcome> {
  const checked = validateCategoryName(raw);
  if (!checked.ok) return checked;
  const name = checked.value;
  const { error } = await client.from("idea_categories").insert({ name, created_by: actor });
  if (!error) return { ok: true, name, created: true };
  if (error.code === "23505") return { ok: true, name, created: false };
  if (error.code === "23514") return { ok: false, error: "這個分類名稱不能用，請換一個" };
  throw new Error(`create idea category: ${error.message}`);
}
