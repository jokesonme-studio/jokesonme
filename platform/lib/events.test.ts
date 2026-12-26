import { test } from "node:test";
import assert from "node:assert/strict";
import { validateEvent } from "./events.ts";

test("內部行程輸入驗證", () => {
  assert.deepEqual(validateEvent({ date: "2026-10-12", time: "19:00", title: " 討論 11 月號 " }), { date: "2026-10-12", time: "19:00", title: "討論 11 月號", notes: "" });
  assert.deepEqual(validateEvent({ date: "2026-10-12", time: "", title: "排練" }), { date: "2026-10-12", time: null, title: "排練", notes: "" });
  assert.deepEqual(validateEvent({ date: "2026-10-12", title: "  " }), { error: "請填寫標題" });
  assert.deepEqual(validateEvent({ date: "10/12", title: "x" }), { error: "日期格式不正確" });
  assert.deepEqual(validateEvent({ date: "2026-10-12", time: "25:00", title: "x" }), { error: "時間格式要像 19:00" });
});

test("不存在的日期（2 月 30 日）要擋下來，閏年的 2/29 可以", () => {
  assert.deepEqual(validateEvent({ date: "2027-02-30", title: "x" }), { error: "日期格式不正確" });
  assert.ok(!("error" in validateEvent({ date: "2028-02-29", title: "x" })));
});

test("備註剛好 1000 字可以存，多一個字就說原因，不默默截掉", () => {
  const e = (n: number) => validateEvent({ date: "2026-10-12", title: "會", notes: "字".repeat(n) });
  assert.equal((e(1000) as { notes: string }).notes.length, 1000);
  assert.match((e(1001) as { error: string }).error, /1000/);
});
