// 最後更新：2026-12-14 07:54（台北時間）
// 誰幫忙的：看笑小柏 worker（Antigravity）
// 修改摘要：筆記新增、編輯與指派動作支援非演出分類（category）與縮圖網址（image_url），指派演出時自動清空非演出分類。
"use server";
// 靈感的寫入（spec: Assign idea to a show）。
import { revalidatePath } from "next/cache";
import { requireAction } from "@/lib/auth/current";
import { db } from "@/lib/supabase";
import { isExtraNoteCategory, validateNoteImageUrl, validateNoteText } from "@/lib/note-filter";

const str = (fd: FormData, k: string) => (typeof fd.get(k) === "string" ? String(fd.get(k)).trim() : "");

function refresh(showIds: (string | null | undefined)[] = []) {
  revalidatePath("/ideas");
  revalidatePath("/shows");
  for (const id of showIds) if (id) revalidatePath(`/shows/${id}`);
}

export async function createIdea(fd: FormData) {
  const me = await requireAction("ideas");
  const textCheck = validateNoteText(str(fd, "text"));
  if (!textCheck.ok) throw new Error(textCheck.error);
  const showId = str(fd, "show_id") || null;
  const rawCategory = str(fd, "category");
  const category = showId ? null : (isExtraNoteCategory(rawCategory) ? rawCategory : null);
  const imgCheck = validateNoteImageUrl(str(fd, "image_url"));
  if (!imgCheck.ok) throw new Error(imgCheck.error);
  const { error } = await db(`user:${me.id}`).from("ideas").insert({
    text: textCheck.value,
    author_user_id: me.id,
    show_id: showId,
    category,
    image_url: imgCheck.value,
  });
  if (error) throw new Error(error.message);
  refresh([showId]);
}

export async function updateIdea(fd: FormData) {
  const me = await requireAction("ideas");
  const id = str(fd, "id");
  const textCheck = validateNoteText(str(fd, "text"));
  if (!textCheck.ok) throw new Error(textCheck.error);
  const patch: Record<string, string | null> = { text: textCheck.value };
  if (fd.has("image_url")) {
    const imgCheck = validateNoteImageUrl(str(fd, "image_url"));
    if (!imgCheck.ok) throw new Error(imgCheck.error);
    patch.image_url = imgCheck.value;
  }
  if (fd.has("set_scope")) {
    const showId = str(fd, "show_id") || null;
    const rawCategory = str(fd, "category");
    patch.show_id = showId;
    patch.category = showId ? null : (isExtraNoteCategory(rawCategory) ? rawCategory : null);
  }
  const { error } = await db(`user:${me.id}`).from("ideas").update(patch).eq("id", id);
  if (error) throw new Error(error.message);
  refresh([str(fd, "show_id"), str(fd, "from_show_id")]);
}

/** 指派到某場演出或非演出分類；show_id 空字串 = 退回未關聯演出（可同時帶 category）。 */
export async function assignIdea(fd: FormData) {
  const me = await requireAction("ideas");
  const id = str(fd, "id");
  const showId = str(fd, "show_id") || null;
  const rawCategory = str(fd, "category");
  const category = showId ? null : (isExtraNoteCategory(rawCategory) ? rawCategory : null);
  const { error } = await db(`user:${me.id}`).from("ideas").update({ show_id: showId, category }).eq("id", id);
  if (error) throw new Error(error.message);
  refresh([showId, str(fd, "from_show_id")]);
}

export async function setIdeaArchived(fd: FormData) {
  const me = await requireAction("ideas");
  const archive = str(fd, "archive") === "1";
  const { error } = await db(`user:${me.id}`).from("ideas").update({ archived_at: archive ? new Date().toISOString() : null }).eq("id", str(fd, "id"));
  if (error) throw new Error(error.message);
  refresh([str(fd, "show_id")]);
}
