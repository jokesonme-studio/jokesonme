// 最後更新：2026-12-14 07:50（台北時間）
// 誰幫忙的：看笑小柏 worker（Antigravity）
// 修改摘要：擴充 Idea 模型支援非演出分類（category）、縮圖網址（imageUrl）與最後更新時間（updatedAt）。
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
  imageUrl: string | null;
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
  image_url: string | null;
  created_at: string;
  updated_at: string;
  archived_at: string | null;
  line_messages: { user_id: string; sent_at: string } | null;
};

const COLUMNS = "id, text, author_user_id, show_id, category, image_url, created_at, updated_at, archived_at, line_messages(user_id, sent_at)";
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function toIdea(r: Row): Idea {
  return {
    id: r.id,
    text: r.text,
    authorUserId: r.author_user_id,
    showId: r.show_id,
    category: isExtraNoteCategory(r.category) ? r.category : null,
    imageUrl: r.image_url ?? null,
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
  input: { text: string; authorUserId: string; showId: string | null; category?: ExtraNoteCategory | null; imageUrl?: string | null },
): Promise<Idea> {
  const category = input.showId ? null : (input.category ?? null);
  const { data, error } = await db(actor)
    .from("ideas")
    .insert({
      text: input.text,
      author_user_id: input.authorUserId,
      show_id: input.showId,
      category,
      image_url: input.imageUrl ?? null,
    })
    .select(COLUMNS)
    .single<Row>();
  if (error) throw new Error(`insert idea: ${error.message}`);
  return toIdea(data);
}
