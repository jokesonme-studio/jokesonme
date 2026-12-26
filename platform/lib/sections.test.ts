import { test } from "node:test";
import assert from "node:assert/strict";
import { canCapture, PHONE_SECTIONS, sectionOf, sectionsFor, SWITCHES } from "./sections.ts";

test("每個網址都標出所屬的入口", () => {
  for (const [path, key] of [
    ["/home", "home"], ["/todos", "home"], ["/shows", "shows"], ["/shows/abc", "shows"], ["/deals", "shows"], ["/calendar", "calendar"], ["/youtube-schedule", "calendar"],
    ["/ideas", "notes"], ["/ideas/venue-availability", "notes"], ["/finance", "money"], ["/finance/inbox", "money"], ["/finance/shows/abc", "money"], ["/tools", "tools"], ["/tickets", "tools"],
    ["/me", null], ["/admin/users", null], ["/showsomething", null],
  ] as const) assert.equal(sectionOf(path), key, path);
});

test("三種角色看到的入口", () => {
  const six = ["首頁", "演出", "錢", "行程", "筆記", "工具"];
  assert.deepEqual(sectionsFor("admin").map((s) => s.label), six);
  assert.deepEqual(sectionsFor("member").map((s) => s.label), six);
  assert.deepEqual(sectionsFor("finance_partner").map((s) => s.label), ["錢"]);
  assert.deepEqual([canCapture("admin"), canCapture("member"), canCapture("finance_partner")], [true, true, false]);
});

test("手機底部依序是首頁、演出、錢、筆記", () => {
  assert.deepEqual(sectionsFor("member").filter((s) => PHONE_SECTIONS.includes(s.key)).map((s) => s.label), ["首頁", "演出", "錢", "筆記"]);
});

test("頁首切換的每個選項都屬於同一區", () => {
  for (const [key, options] of Object.entries(SWITCHES)) for (const o of options) assert.equal(sectionOf(o.href), key);
});
