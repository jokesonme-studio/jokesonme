// 一次性（change template-as-note）：1) 還沒演的月號補上提醒筆記 2) 已演完場次「沒勾完的自動待辦」收起來（軟刪除，可復原）。
// 預設 dry-run；寫入要加 --apply --expect=<筆記數>,<待辦數>，和當下數量不同就停。手動或 LINE 建的待辦、已勾完的都不會碰。
// 用法：node --env-file=.env.local scripts/oneoff-template-notes-20261226.mts [--apply --expect=11,16]
import { db } from "../lib/supabase.ts";
import { todayInTaipei } from "../lib/dates.ts";
import { listTemplateItems, needsReminder, reminderNoteId, reminderNoteText } from "../lib/templates.ts";

const apply = process.argv.includes("--apply");
const expect = process.argv.find((a) => a.startsWith("--expect="))?.slice(9);
const client = db("migration");
const today = todayInTaipei();
const text = reminderNoteText(await listTemplateItems("migration"));
if (!text) throw new Error("範本是空的");

const { data: shows, error } = await client.from("shows").select("id, name, type, performance_date, created_at").eq("kind", "performance").eq("status", "active");
if (error) throw error;
const upcoming = shows.filter((s) => needsReminder(s, today));
const { data: existing, error: e1 } = await client.from("ideas").select("id").in("id", upcoming.map((s) => reminderNoteId(s.id)));
if (e1) throw e1;
const has = new Set(existing.map((i) => i.id));
const toAdd = upcoming.filter((s) => !has.has(reminderNoteId(s.id)));

const { data: open, error: e2 } = await client.from("todos").select("id, title, shows!inner(name, performance_date)")
  .eq("source", "template").is("done_at", null).is("deleted_at", null).lt("shows.performance_date", today);
if (e2) throw e2;

console.log(`${apply ? "APPLY" : "DRY-RUN"}：補 ${toAdd.length} 則提醒筆記、收起 ${open.length} 件自動待辦\n\n${text}\n`);
for (const s of toAdd) console.log(`+ 筆記　${s.performance_date} ${s.name}`);
for (const t of open as unknown as { id: string; title: string; shows: { name: string } }[]) console.log(`- 待辦　${t.id} ${t.shows.name}｜${t.title}`);

if (apply) {
  if (expect !== `${toAdd.length},${open.length}`) throw new Error(`數量和 --expect 不同（現在是 ${toAdd.length},${open.length}），沒有寫入`);
  if (toAdd.length) {
    // 日期用演出建立的時間：筆記頁依更新時間排，才不會一次把大家最近的筆記擠下去
    const { error: e } = await client.from("ideas").insert(toAdd.map((s) => ({ id: reminderNoteId(s.id), text, show_id: s.id, created_at: s.created_at, updated_at: s.created_at })));
    if (e) throw e;
  }
  if (open.length) {
    const { data, error: e } = await client.from("todos").update({ deleted_at: new Date().toISOString() })
      .in("id", open.map((t) => t.id)).eq("source", "template").is("done_at", null).is("deleted_at", null).select("id");
    if (e) throw e;
    console.log(`已收起 ${data.length} 件`);
  }
  console.log("已寫入");
}
