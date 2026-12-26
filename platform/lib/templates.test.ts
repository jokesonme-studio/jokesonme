import { test } from "node:test";
import assert from "node:assert/strict";
import { isReminderNote, needsReminder, reminderNoteId, reminderNoteText, type TemplateItem } from "./templates.ts";
import { noteUrl } from "./claude/notes.ts";

const item = (title: string, offsetDays: number, defaultAssignee: string | null, sortOrder: number): TemplateItem => ({ id: title, title, offsetDays, defaultAssignee, sortOrder });

test("範本整理成一則筆記：依時間分段、負責人寫在前面、沒有日期也沒有勾選框", () => {
  const text = reminderNoteText([item("剪輯說明", 2, null, 30), item("麥克風", -7, "大弋", 20), item("DV", -7, "芭樂", 10), item("進場", 0, null, 5)]);
  assert.equal(text, "# 演出提醒\n\n**演出前 7 天**\n- 芭樂：DV\n- 大弋：麥克風\n\n**演出當天**\n- 進場\n\n**演出後 2 天**\n- 剪輯說明");
  assert.equal(reminderNoteText([]), null);
});

test("同一場的筆記 id 固定、不同場不同，而且是合法 uuid", () => {
  const a = "00000000-0000-4000-8000-0000000000b1", b = "00000000-0000-4000-8000-0000000000b3";
  assert.equal(reminderNoteId(a), reminderNoteId(a));
  assert.notEqual(reminderNoteId(a), reminderNoteId(b));
  assert.match(reminderNoteId(a), /^[0-9a-f]{8}-[0-9a-f]{4}-8[0-9a-f]{3}-8[0-9a-f]{3}-[0-9a-f]{12}$/);
});

test("只有還沒演完、有日期的月號要提醒筆記", () => {
  const today = "2026-11-03";
  assert.equal(needsReminder({ type: "monthly", performance_date: "2026-11-02" }, today), false);
  assert.equal(needsReminder({ type: "monthly", performance_date: "2026-11-03" }, today), true);
  assert.equal(needsReminder({ type: "monthly", performance_date: "2026-11-21" }, today), true);
  assert.equal(needsReminder({ type: "monthly", performance_date: null }, today), false);
  assert.equal(needsReminder({ type: "special", performance_date: "2026-11-21" }, today), false);
  assert.equal(needsReminder({ type: "other", performance_date: "2026-11-21" }, today), false);
});

test("提醒筆記認得出來；一般筆記、搬到別場或拿掉演出的都當一般筆記", () => {
  const show = "00000000-0000-4000-8000-0000000000b1", id = reminderNoteId(show);
  assert.equal(isReminderNote({ id, showId: show }), true);
  assert.equal(isReminderNote({ id, showId: "00000000-0000-4000-8000-0000000000b3" }), false);
  assert.equal(isReminderNote({ id, showId: null }), false);
  assert.equal(isReminderNote({ id: show, showId: show }), false);
  assert.equal(noteUrl("http://x", { id, showId: show, archivedAt: null }), `http://x/shows/${show}`);
});
