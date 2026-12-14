#!/usr/bin/env bash
# 反向驗證 0022（稅務預留自動重算 trigger）的測試真的有抓到東西：把修正拿掉，tax_reserve_trigger.test.sql 必須失敗。
# 最後更新：2026-12-07（Claude Code（Claude Opus 5.5）協助）
# 修改摘要：新增（PR #25 第一次審查：反向驗證要能重現）。四種情況各建一次拋棄式庫 jokesonme_reverse：
#   no-trigger    拿掉三個 trigger                      → 直接寫入不重算，1. 起就失敗
#   no-deferred   延後清單（c_deferred）改成永遠不成立   → 10.／12.／13. 的重算次數、稽核、取鎖順序失敗
#   no-syncing    「finance_sync_tax_reserve 正在寫」偵測拿掉 → 1. 起失敗（重算自己寫的預留又觸發重算：次數加倍、跨年時預留消失）
#   old-0022      6411b0e 的舊版 0022                     → 6.／10.／12.／13. 失敗
# 第二次審查（pr25-rereview S-3）後：no-deferred／no-syncing 的替換字串改用 0022 現行的 ASCII 字界寫法 (^|[^A-Za-z0-9_])。
# 每種情況把 ON_ERROR_STOP 關掉跑完整支測試，列出所有 FAIL，檢查預期的那幾項都有出現。
# 只動本機名為 jokesonme_reverse 的資料庫，結束（含失敗）一定刪掉；不碰 Supabase。
set -euo pipefail
cd "$(dirname "$0")/.."
case "${PGHOST:-}" in ""|/*|localhost|127.0.0.1|::1) ;; *) echo "拒絕執行：PGHOST=$PGHOST 不是本機"; exit 2;; esac
DB=jokesonme_reverse
TMP=$(mktemp -d)
cleanup() { dropdb --if-exists "$DB" >/dev/null 2>&1 || true; rm -rf "$TMP"; }
trap cleanup EXIT
MIG=supabase/migrations/0022_tax_reserve_auto_trigger.sql
TEST=supabase/test/tax_reserve_trigger.test.sql
sed 's/^\\set ON_ERROR_STOP on$/\\set ON_ERROR_STOP off/' "$TEST" > "$TMP/test.sql"

fresh_db() {
  dropdb --if-exists "$DB" >/dev/null 2>&1; createdb "$DB"
  psql -q -X -v ON_ERROR_STOP=1 -d "$DB" -f supabase/test/local-shim.sql >/dev/null
  for f in supabase/migrations/*.sql; do psql -q -X -v ON_ERROR_STOP=1 -d "$DB" -f "$f" >/dev/null 2>&1; done
}

fail=0
# $1 名稱；$2 要先對庫執行的 SQL 檔（拿掉修正）；其餘參數：必須出現的 FAIL 訊息片段
run_case() {
  local name=$1 breaker=$2; shift 2
  fresh_db
  psql -q -X -v ON_ERROR_STOP=1 -1 -d "$DB" -f "$breaker" >/dev/null 2>&1
  psql -q -X -d "$DB" -f "$TMP/test.sql" > "$TMP/$name.log" 2>&1 || true
  echo "== $name"
  grep -o 'ERROR:  FAIL: .*' "$TMP/$name.log" | sed 's/^ERROR:  /   /' | cut -c1-160 || true
  if grep -q 'TAX RESERVE TRIGGER TESTS PASSED' "$TMP/$name.log" && ! grep -q 'ERROR:' "$TMP/$name.log"; then
    echo "   !! 測試沒有失敗"; fail=1; return
  fi
  local want
  for want in "$@"; do
    if grep -qF -- "$want" "$TMP/$name.log"; then echo "   OK 有抓到：$want"; else echo "   !! 沒抓到：$want"; fail=1; fi
  done
}

echo "drop trigger transactions_sync_tax_reserve_ins on transactions; drop trigger transactions_sync_tax_reserve_upd on transactions; drop trigger transactions_sync_tax_reserve_del on transactions;" > "$TMP/no-trigger.sql"
sed -E "s/^(  c_deferred constant text := ).*;$/\1'(^|[^A-Za-z0-9_])__deferred_disabled__\\\\(\\\\)';/" "$MIG" > "$TMP/no-deferred.sql"
sed -E "s/^(  c_syncing  constant text := ).*;$/\1'(^|[^A-Za-z0-9_])__syncing_disabled__\\\\(\\\\)';/" "$MIG" > "$TMP/no-syncing.sql"
# 確認 sed 真的改到（避免檔案格式改了、反向驗證悄悄變成沒拿掉任何東西）
grep -q '__deferred_disabled__' "$TMP/no-deferred.sql" || { echo "no-deferred 變體沒有改到 c_deferred"; exit 1; }
grep -q '__syncing_disabled__' "$TMP/no-syncing.sql" || { echo "no-syncing 變體沒有改到 c_syncing"; exit 1; }

run_case no-trigger "$TMP/no-trigger.sql" \
  "FAIL: 應有 INSERT／UPDATE／DELETE 三個 trigger" "FAIL: 一筆 INSERT 應重算 1 次" "FAIL: 有 "
run_case no-deferred "$TMP/no-deferred.sql" \
  "FAIL: finance_save_transaction（新增）應只重算 1 次" \
  "FAIL: finance_oen_approve 開著 trigger 的稽核／重算次數／結果與 PR 前不同" \
  "FAIL: 部分略過的匯入應只重算 2 次"
run_case no-syncing "$TMP/no-syncing.sql" \
  "FAIL: 一筆 INSERT 應重算 1 次" "FAIL: 跨年後應只剩一筆預留"
# 6411b0e 當時這支還叫 0021（合併前改號成 0022）
OLD_MIG=supabase/migrations/0021_tax_reserve_auto_trigger.sql
if git cat-file -e 6411b0e:platform/$OLD_MIG 2>/dev/null; then
  git show 6411b0e:platform/$OLD_MIG | sed "s/'0021_tax_reserve_auto_trigger'/'0022_tax_reserve_auto_trigger'/" > "$TMP/old-0022.sql"
  run_case old-0022 "$TMP/old-0022.sql" \
    "FAIL: 直接改預留金額應重算 1 次" \
    "FAIL: finance_oen_approve 開著 trigger 的稽核／重算次數／結果與 PR 前不同" \
    "FAIL: 部分略過的匯入應只重算 2 次"
fi

if [[ $fail == 0 ]]; then echo "REVERSE CHECKS PASSED（拿掉修正時測試都會失敗）"; else echo "REVERSE CHECKS FAILED"; exit 1; fi
