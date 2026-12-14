// 最後更新：2026-12-15 07:56（台北時間）
// 誰幫忙的：Cub／Claude Code（Claude Opus 5.5）
// 修改摘要：新增：檢查 supabase/migrations 檔名的編號不重複、格式正確，且每支檔案自己寫進 _migrations 的名字跟檔名一致（2026-12-15 PR #25 與 #26 都用了 0021，合併前才發現）。
//
// 純函式，不讀檔：呼叫端（測試、scripts/check-migrations.mts、db:migrate）把檔名與內容傳進來。

export type MigrationFile = { file: string; sql: string };

const NAME_RE = /^(\d{4})_[a-z0-9_]+\.sql$/;
const SELF_RECORD_RE = /insert\s+into\s+_migrations\s*\(\s*name\s*\)\s*values\s*\(\s*'([^']+)'/gi;

/** 回傳所有問題（空陣列＝沒問題）。每一條都是給人看的中文說明。 */
export function checkMigrations(files: MigrationFile[]): string[] {
  const problems: string[] = [];
  const byNumber = new Map<string, string[]>();
  for (const { file, sql } of files) {
    const m = NAME_RE.exec(file);
    if (!m) {
      problems.push(`檔名格式不對：${file}（要是 4 位數編號_小寫英數底線.sql，例如 0023_add_xxx.sql）`);
      continue;
    }
    byNumber.set(m[1], [...(byNumber.get(m[1]) ?? []), file]);
    const name = file.slice(0, -".sql".length);
    for (const r of sql.matchAll(SELF_RECORD_RE)) {
      if (r[1] !== name) problems.push(`${file} 寫進 _migrations 的名字是 '${r[1]}'，跟檔名不一致（改號時要一起改）`);
    }
  }
  for (const [num, list] of [...byNumber].sort()) {
    if (list.length > 1) problems.push(`編號 ${num} 重複：${list.sort().join("、")}。請把後合併的那支改成下一個沒用過的編號`);
  }
  return problems;
}

/** 下一個可用的編號（給錯誤訊息與新增 migration 參考）。 */
export function nextMigrationNumber(files: string[]): string {
  const nums = files.map((f) => NAME_RE.exec(f)?.[1]).filter((x): x is string => !!x).map(Number);
  return String((nums.length ? Math.max(...nums) : 0) + 1).padStart(4, "0");
}
