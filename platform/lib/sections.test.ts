import { test } from "node:test";
import assert from "node:assert/strict";
import { canCapture, PHONE_SECTIONS, sectionOf, sectionsFor, SWITCHES } from "./sections.ts";

test("每個網址都標出所屬的入口", () => {
  for (const [path, key] of [
    ["/home", "home"], ["/todos", "todos"], ["/shows", "shows"], ["/shows/abc", "shows"], ["/deals", "shows"], ["/calendar", "calendar"], ["/youtube-schedule", "calendar"],
    ["/ideas", "notes"], ["/ideas/venue-availability", "notes"], ["/finance", "money"], ["/finance/inbox", "money"], ["/finance/shows/abc", "money"], ["/tools", "tools"], ["/tickets", "dev"],
    ["/me", null], ["/admin/users", null], ["/showsomething", null],
  ] as const) assert.equal(sectionOf(path), key, path);
});

test("三種角色看到的入口", () => {
  const all = ["首頁", "待辦", "演出", "錢", "行程", "筆記", "開發", "工具"];
  assert.deepEqual(sectionsFor("admin").map((s) => s.label), all);
  assert.deepEqual(sectionsFor("member").map((s) => s.label), all);
  assert.deepEqual(sectionsFor("finance_partner").map((s) => s.label), ["錢"]);
  assert.deepEqual([canCapture("admin"), canCapture("member"), canCapture("finance_partner")], [true, true, false]);
});

test("手機底部依序是首頁、行程、錢、筆記", () => {
  assert.deepEqual(PHONE_SECTIONS.map((k) => sectionsFor("member").find((s) => s.key === k)?.label), ["首頁", "行程", "錢", "筆記"]);
});

test("頁首切換的每個選項都屬於同一區；手機的工具切換另外帶到開發", () => {
  for (const key of ["shows", "calendar"] as const) for (const o of SWITCHES[key]) assert.equal(sectionOf(o.href), key);
  assert.deepEqual(SWITCHES.tools.map((o) => sectionOf(o.href)), ["tools", "dev"]);
});
