// 最後更新：2026-12-14 10:35（台北時間）
// 誰幫忙的：OpenBot／Claude Opus 5.5
// 修改摘要：第八輪：新增 autosaveIdea（網頁自動儲存：用瀏覽器先產生的 id 建立、重送不重複；之後依 id 更新，帶 updated_at 偵測別處改過的衝突）。
//
// 靈感（spec: idea-library）。群組「#」指令與網頁都會建立；可指派到演出、分類、封存。
import { db, type Actor } from "./supabase.ts";
import { isExtraNoteCategory, type ExtraNoteCategory } from "./note-filter.ts";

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
  const { data, error } = await db(actor).from("ideas").select(COLUMNS).eq("id", id).maybeSingle<Row>();
  if (error) throw new Error(`get idea: ${error.message}`);
  return data ? toIdea(data) : null;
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
  | { ok: false; kind: "gone" };

/**
 * 網頁自動儲存（spec idea-library）：id 空＝建立一則；有 id＝更新內容（setScope 才改分類）。
 * 更新時若帶 baseUpdatedAt 且不是 force，只有資料庫的 updated_at 還等於它才寫入；
 * 不相等代表別處（另一個分頁）剛改過，回 conflict，不覆蓋。updated_at 由資料庫 trigger 照常更新。
 * text 要先檢查過（validateNoteText）。LINE /筆記與 Claude 外掛只會新增，不會跟這裡互相覆蓋。
 */
export async function autosaveIdea(actor: Actor, authorUserId: string, input: AutosaveInput): Promise<AutosaveOutcome> {
  const showId = input.showId && UUID_RE.test(input.showId) ? input.showId : null;
  const category = showId ? null : (input.category ?? null);
  if (!input.id) {
    const newId = input.newId && UUID_RE.test(input.newId) ? input.newId : undefined;
    const ins = await db(actor)
      .from("ideas")
      .insert({ ...(newId ? { id: newId } : {}), text: input.text, author_user_id: authorUserId, show_id: showId, category })
      .select(COLUMNS)
      .single<Row>();
    if (!ins.error) {
      const idea = toIdea(ins.data);
      return { ok: true, id: idea.id, updatedAt: idea.updatedAt, createdAt: idea.createdAt, created: true, showId: idea.showId, category: idea.category };
    }
    // 同一個 newId 已經建立過（例如關分頁時送出的請求其實成功了、草稿還原後重送）→ 改成更新那一則，不重複建立
    if (ins.error.code !== "23505" || !newId) throw new Error(`insert idea: ${ins.error.message}`);
    return autosaveIdea(actor, authorUserId, { ...input, id: newId, newId: null, baseUpdatedAt: null, force: true });
  }
  if (!UUID_RE.test(input.id)) return { ok: false, kind: "gone" };
  const patch: Record<string, string | null> = { text: input.text };
  if (input.setScope) {
    patch.show_id = showId;
    patch.category = category;
  }
  let q = db(actor).from("ideas").update(patch).eq("id", input.id);
  if (input.baseUpdatedAt && !input.force) q = q.eq("updated_at", input.baseUpdatedAt);
  const { data, error } = await q.select("id, updated_at, created_at, show_id, category").returns<{ id: string; updated_at: string; created_at: string; show_id: string | null; category: string | null }[]>();
  if (error) throw new Error(`autosave idea: ${error.message}`);
  const row = data?.[0];
  if (row) {
    return {
      ok: true, id: row.id, updatedAt: row.updated_at, createdAt: row.created_at, created: false,
      showId: row.show_id, category: isExtraNoteCategory(row.category) ? row.category : null,
    };
  }
  const current = await getIdea(actor, input.id);
  if (!current) return { ok: false, kind: "gone" };
  return { ok: false, kind: "conflict", current: { text: current.text, updatedAt: current.updatedAt } };
}
