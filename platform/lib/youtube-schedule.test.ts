// 最後更新：2026-12-21
// 誰幫忙的：Claude Code（Claude Opus 5.5）
// 修改摘要：YouTube 頻道影片排程：14 週筆數、日期皆週三且遞增、篩選與各分類筆數、《看我訪談》1/27、3/17 空窗期與 4 個補片方案。
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  GAP_OPTIONS, YOUTUBE_SCHEDULE, nextUpload, scheduleByMonth, uploads, uploadStatus, videosFor,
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

test("《看我訪談》落在 2027/01/27（三），標為焦點", () => {
  const w = YOUTUBE_SCHEDULE.find((x) => x.title.includes("《看我訪談》"));
  assert.ok(w);
  assert.equal(w.dateLabel, "2027/01/27（三）");
  assert.equal(w.status, "目標上片日");
  assert.equal(w.highlight, "focus");
  assert.match(w.note, /Karren/);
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

const on = (date: string) => YOUTUBE_SCHEDULE.find((w) => w.date === date)!;

test("依月份分組，14 週都在，沒有重複", () => {
  const months = scheduleByMonth();
  assert.deepEqual(months.map((m) => [m.month, m.weeks.length]), [["2026-12", 2], ["2027-01", 4], ["2027-02", 4], ["2027-03", 4]]);
  assert.deepEqual(months.flatMap((m) => m.weeks), [...YOUTUBE_SCHEDULE]);
});

test("缺片不算一支片，3/24 算", () => {
  assert.equal(uploads().length, 13);
  assert.ok(!uploads().some((w) => w.date === "2027-03-17"));
  assert.ok(uploads().some((w) => w.date === "2027-03-24"));
});

test("畫面上的五種狀態", () => {
  const today = "2026-12-26";
  for (const [date, status] of [["2026-12-23", "已上片"], ["2026-12-30", "剪輯中"], ["2027-01-13", "待剪"], ["2027-01-27", "重點片"], ["2027-03-17", "缺片"], ["2027-03-24", "待剪"]] as const)
    assert.equal(uploadStatus(on(date), today), status, date);
  assert.equal(uploadStatus(on("2026-12-30"), "2026-12-30"), "剪輯中"); // 上片當天還不算已上片
  assert.equal(uploadStatus(on("2027-01-27"), "2027-02-01"), "已上片");
  assert.equal(uploadStatus(on("2027-03-17"), "2027-04-01"), "缺片");
});

test("下一支：跳過缺片，排程用完是 null", () => {
  assert.equal(nextUpload("2026-12-26")!.title, "維修中心 ep11");
  assert.equal(nextUpload("2026-12-30")!.date, "2026-12-30");
  assert.equal(nextUpload("2027-03-11")!.date, "2027-03-24");
  assert.equal(nextUpload("2027-03-25"), null);
});

test("演出頁只列自己的影片，不靠名稱配對", () => {
  const titles = (id: string) => videosFor(id).map((w) => w.title.match(/《.+?》/)?.[0]);
  assert.deepEqual(titles("a9edd1cc-7c4e-4601-a58b-36dadf15e5e0"), ["《看我訪談》", "《看我心臟病》", "《看我壞孩子》"]); // 看我笑話 第 2 季 12 月號
  assert.deepEqual(titles("ec3f4e69-31ce-4330-a617-dec724d2d6cd"), ["《看我觸發》"]); // 看我笑話 第 2 季 10 月號
  assert.deepEqual(videosFor("1fe643c2-eef4-4de0-ad8a-0a88f02e298c"), []); // 維修中心 第 2 季 10 月號
  for (const w of YOUTUBE_SCHEDULE) assert.ok(w.showId === null || /^[0-9a-f-]{36}$/.test(w.showId));
  assert.equal(on("2027-03-17").showId, null);
});
