import { test } from "node:test";
import assert from "node:assert/strict";
import { isStoredStage, stageLabel, stageOf } from "./show-stage.ts";

test("2027-03-27 的演出，每一天顯示的階段（spec 範例表）", () => {
  for (const [stage, today, label] of [[null, "2027-01-05", "發想"], ["on_sale", "2027-03-26", "售票"], ["on_sale", "2027-03-27", "演出"], [null, "2027-03-28", "收尾"]] as const)
    assert.equal(stageLabel(stageOf({ stage, performanceDate: "2027-03-27" }, today)), label, today);
});

test("沒有日期：照存的，沒存就是發想", () => {
  assert.equal(stageOf({ stage: null, performanceDate: null }, "2027-01-01"), "ideation");
  assert.equal(stageOf({ stage: "preparing", performanceDate: null }, "2027-01-01"), "preparing");
});

test("只接受演出前的三個階段", () => {
  assert.deepEqual(["ideation", "preparing", "on_sale", "show_day", "wrap_up", "", null].map(isStoredStage), [true, true, true, false, false, false, false]);
});
