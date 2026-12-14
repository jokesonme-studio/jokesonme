// 最後更新：2026-12-15 07:56（台北時間）
// 誰幫忙的：Cub／Claude Code（Claude Opus 5.5）
// 修改摘要：新增：migration 編號撞號檢查的測試，並直接檢查 repo 裡真實的 supabase/migrations（npm test 會擋下撞號的 PR）。
import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { checkMigrations, nextMigrationNumber } from "./migration-names.ts";

const rec = (name: string) => `insert into _migrations (name) values ('${name}') on conflict do nothing;`;

test("repo 裡的 supabase/migrations：編號不重複、檔名格式正確、自記名稱跟檔名一致", () => {
  const dir = fileURLToPath(new URL("../supabase/migrations/", import.meta.url));
  const files = readdirSync(dir).filter((f) => f.endsWith(".sql")).map((file) => ({ file, sql: readFileSync(dir + file, "utf8") }));
  assert.ok(files.length > 20);
  assert.deepEqual(checkMigrations(files), []);
});

test("兩支同編號：報錯並列出兩個檔名", () => {
  const p = checkMigrations([
    { file: "0021_ideas_category_updated.sql", sql: rec("0021_ideas_category_updated") },
    { file: "0021_tax_reserve_auto_trigger.sql", sql: rec("0021_tax_reserve_auto_trigger") },
  ]);
  assert.equal(p.length, 1);
  assert.match(p[0], /編號 0021 重複/);
  assert.match(p[0], /0021_ideas_category_updated\.sql/);
  assert.match(p[0], /0021_tax_reserve_auto_trigger\.sql/);
});

test("改了檔名卻忘了改檔案裡自記的名字：報錯", () => {
  const p = checkMigrations([{ file: "0022_tax_reserve_auto_trigger.sql", sql: rec("0021_tax_reserve_auto_trigger") }]);
  assert.equal(p.length, 1);
  assert.match(p[0], /跟檔名不一致/);
});

test("檔名格式不對：報錯；正常的不報", () => {
  assert.equal(checkMigrations([{ file: "21_x.sql", sql: "" }]).length, 1);
  assert.equal(checkMigrations([{ file: "0023_Add-X.sql", sql: "" }]).length, 1);
  assert.deepEqual(checkMigrations([{ file: "0023_add_x.sql", sql: rec("0023_add_x") }, { file: "0024_y.sql", sql: "" }]), []);
});

test("下一個可用編號", () => {
  assert.equal(nextMigrationNumber(["0001_a.sql", "0022_b.sql", "README.md"]), "0023");
  assert.equal(nextMigrationNumber([]), "0001");
});
