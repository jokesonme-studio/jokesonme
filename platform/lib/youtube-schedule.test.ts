// 最後更新：2026-12-21
// 誰幫忙的：Claude Code（Claude Opus 5.5）
// 修改摘要：YouTube 頻道影片排程：14 週筆數、日期皆週三且遞增、篩選與各分類筆數、《看我訪談》1/27、3/17 空窗期與 4 個補片方案。
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  GAP_OPTIONS, SCHEDULE_FILTERS, SCHEDULE_SUMMARY, YOUTUBE_SCHEDULE, parseScheduleFilter, scheduleByFilter, scheduleCounts,
} from "./youtube-schedule.ts";

const WEEKDAY = ["日", "一", "二", "三", "四", "五", "六"];

test("排程共 14 週，序號 1～14", () => {
  assert.equal(YOUTUBE_SCHEDULE.length, 14);
  assert.deepEqual(YOUTUBE_SCHEDULE.map((w) => w.no), Array.from({ length: 14 }, (_, i) => i + 1));
});

test("日期皆為週三、每週遞增 7 天，顯示日期與 ISO 日期一致", () => {
  let prev: number | null = null;
  for (const w of YOUTUBE_SCHEDULE) {
    const t = Date.parse(`${w.date}T00:00:00Z`);
    assert.equal(new Date(t).getUTCDay(), 3, `${w.date} 不是週三`);
    const [y, m, d] = w.date.split("-");
    assert.equal(w.dateLabel, `${y}/${m}/${d}（${WEEKDAY[3]}）`);
    if (prev !== null) assert.equal(t - prev, 7 * 86_400_000, `${w.date} 沒有接在上一週後`);
    prev = t;
  }
  assert.equal(YOUTUBE_SCHEDULE[0].dateLabel, "2026/12/23（三）");
  assert.equal(YOUTUBE_SCHEDULE.at(-1)!.dateLabel, "2027/03/24（三）");
});

test("各分類筆數：全部 14、已排入剪輯 3、待排入 9、空窗期與銜接 2", () => {
  assert.deepEqual(scheduleCounts(), { all: 14, scheduled: 3, upcoming: 9, gap: 2 });
  assert.equal(scheduleByFilter("all").length, 14);
  assert.deepEqual(scheduleByFilter("scheduled").map((w) => w.no), [1, 2, 3]);
  assert.deepEqual(scheduleByFilter("upcoming").map((w) => w.no), [4, 5, 6, 7, 8, 9, 10, 11, 12]);
  assert.deepEqual(scheduleByFilter("gap").map((w) => w.no), [13, 14]);
  assert.deepEqual(SCHEDULE_FILTERS.map((f) => f.key), ["all", "scheduled", "upcoming", "gap"]);
});

test("篩選參數不合法時回到全部", () => {
  assert.equal(parseScheduleFilter("gap"), "gap");
  assert.equal(parseScheduleFilter("nope"), "all");
  assert.equal(parseScheduleFilter(undefined), "all");
  assert.equal(parseScheduleFilter(["gap"]), "all");
});

test("《看我訪談》落在 2027/01/27（三），標為焦點", () => {
  const w = YOUTUBE_SCHEDULE.find((x) => x.title.includes("《看我訪談》"));
  assert.ok(w);
  assert.equal(w.dateLabel, "2027/01/27（三）");
  assert.equal(w.status, "目標上片日");
  assert.equal(w.highlight, "focus");
  assert.match(w.note, /Karren/);
  assert.ok(SCHEDULE_SUMMARY.some((c) => c.value === "2027/01/27（三）"));
});

test("3/17 空窗期存在，4 個補片方案完整", () => {
  const gap = YOUTUBE_SCHEDULE.find((x) => x.date === "2027-03-17");
  assert.ok(gap);
  assert.equal(gap.category, "gap");
  assert.equal(gap.highlight, "gap");
  assert.equal(gap.status, "需補 1 支片");
  assert.equal(GAP_OPTIONS.length, 4);
  assert.deepEqual(GAP_OPTIONS.map((o) => o.no), [1, 2, 3, 4]);
  for (const kw of ["交換穿搭", "Karren", "快閃", "《會議記錄》"]) {
    assert.ok(GAP_OPTIONS.some((o) => o.title.includes(kw)), `缺少補片方案：${kw}`);
  }
});

test("重點摘要卡 4 張", () => {
  assert.equal(SCHEDULE_SUMMARY.length, 4);
  assert.deepEqual(SCHEDULE_SUMMARY.map((c) => c.value), ["2027/01/06（三）", "9 支", "2027/01/27（三）", "3/17 空窗 1 週"]);
});
