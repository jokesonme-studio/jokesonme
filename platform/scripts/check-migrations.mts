// 檢查 supabase/migrations 的編號沒有重複（db:migrate 跑之前先跑；也可單獨 npm run db:check）。
// 有問題就印出來、退出碼 1，不連資料庫。
import { readdirSync, readFileSync } from "node:fs";
import { checkMigrations, nextMigrationNumber } from "../lib/migration-names.ts";
const dir = new URL("../supabase/migrations/", import.meta.url);
const names = readdirSync(dir).filter((f) => f.endsWith(".sql"));
const problems = checkMigrations(names.map((file) => ({ file, sql: readFileSync(new URL(file, dir), "utf8") })));
if (problems.length) {
  console.error("migration 檢查沒過，先修好再套用：");
  for (const p of problems) console.error("  - " + p);
  console.error(`下一個可用編號：${nextMigrationNumber(names)}`);
  process.exit(1);
}
console.log(`migration 檢查通過（${names.length} 支，下一個可用編號 ${nextMigrationNumber(names)}）`);
