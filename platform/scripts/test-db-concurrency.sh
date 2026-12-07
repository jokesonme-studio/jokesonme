#!/usr/bin/env bash
# 併發測試：0021 稅務預留 trigger 與 finance_* 函式的取鎖順序（PR #25 第一次審查 M1）。
# 最後更新：2026-12-07（Claude Code（Claude Opus 5.5）協助）
# 修改摘要：新增。兩條連線交錯執行，證明
#   1. 兩個同時進行、明細專案順序相反的 finance_oen_approve（A：甲→乙，B：乙→甲）不會死鎖；
#   2. 兩個同時進行的 finance_import_transactions（A 的甲全是重複、只有乙是新列；B 甲乙都有新列）不會死鎖；
#   並且在「延後清單拿掉」（= 修正前每個語句結束就取鎖）時兩種情況都會被 PostgreSQL 判定死鎖，證明測試有反向驗證力。
# 交錯方式是確定性的，不靠計時：測試專用的 AFTER INSERT 語句 trigger zz_conc_pause（名稱排序在 0021 的 trigger 之後）
# 讓 application_name 為 conc_pause_* 的連線在交易中第一次寫入 transactions 後，停在控制連線握著的 advisory lock（閘門）上；
# 腳本確認每條連線都到了預期的位置，才打開閘門：
#   oen 情境：A、B 都在第一筆寫入後停在閘門，輪詢 pg_stat_activity 等到兩邊都是 wait_event_type = 'Lock'。
#   import 情境（只有 A 停在閘門；B 的 application_name 不是 conc_pause_*，不會停），兩種模式分開判斷：
#     預期 ok（修正後）：開閘前輪詢 $TMP/conc_B.rc，要求它出現且為 0 —— B 在 A 停住期間已經成功做完，
#       這就是要證明的性質（A 停在閘門時沒握任何專案鎖）。B 晚開始或還沒連上都不會讓閘門提早打開。
#     預期 deadlock（修正前）：等到 B 在 pg_stat_activity 上是 wait_event_type = 'Lock'（卡在 A 握著的乙）才開閘。
#   等待都有 15 秒上限，逾時印出兩邊的 log 並判失敗。
# 第二次審查（pr25-rereview S-2）後修正：import 情境原本用「B 不存在或在等鎖」，B 還沒連上就成立、閘門提早打開，
#   改成上面兩種模式分開判斷；unfixed 變體的 c_deferred 改用 0021 現行的 ASCII 字界寫法（S-3）。
# 只動本機拋棄式資料庫 jokesonme_concurrency，結束（含失敗、Ctrl-C）一定終止殘留連線並刪庫；不碰 Supabase。
# 用法：bash scripts/test-db-concurrency.sh [連跑次數，預設 1]
set -euo pipefail
cd "$(dirname "$0")/.."
case "${PGHOST:-}" in ""|/*|localhost|127.0.0.1|::1) ;; *) echo "拒絕執行：PGHOST=$PGHOST 不是本機"; exit 2;; esac
RUNS=${1:-1}
DB=jokesonme_concurrency
TMP=$(mktemp -d)
GATE=777001
CTRL_PID=""

cleanup() {
  set +e
  [[ -n "$CTRL_PID" ]] && { exec 3>&- 2>/dev/null; kill "$CTRL_PID" 2>/dev/null; }
  jobs -p | xargs -r kill 2>/dev/null
  psql -X -q -d postgres -c "select pg_terminate_backend(pid) from pg_stat_activity where datname = '$DB' and pid <> pg_backend_pid()" >/dev/null 2>&1
  dropdb --if-exists "$DB" >/dev/null 2>&1
  rm -rf "$TMP"
}
trap cleanup EXIT INT TERM

q() { psql -X -q -tA -v ON_ERROR_STOP=1 -d "$DB" "$@"; }

# ---- 建庫：全部 migration＋測試專用的暫停 trigger ----
dropdb --if-exists "$DB" >/dev/null 2>&1; createdb "$DB"
psql -X -q -v ON_ERROR_STOP=1 -d "$DB" -f supabase/test/local-shim.sql >/dev/null
for f in supabase/migrations/*.sql; do psql -X -q -v ON_ERROR_STOP=1 -d "$DB" -f "$f" >/dev/null 2>&1; done
q <<SQL
set app.actor = 'migration';
insert into shows (id, name, type) values
  ('00000000-0000-0000-0000-0000000000c1', '併發甲', 'special'),
  ('00000000-0000-0000-0000-0000000000c2', '併發乙', 'special');
create function conc_pause() returns trigger language plpgsql as \$\$
begin
  if current_setting('application_name') like 'conc_pause_%' and coalesce(current_setting('conc.paused', true), '') <> 'yes' then
    perform set_config('conc.paused', 'yes', true);
    perform pg_advisory_xact_lock_shared($GATE);
  end if;
  return null;
end \$\$;
create trigger zz_conc_pause after insert on transactions for each statement execute function conc_pause();
SQL

MIG=supabase/migrations/0021_tax_reserve_auto_trigger.sql
sed -E "s/^(  c_deferred constant text := ).*;$/\1'(^|[^A-Za-z0-9_])__deferred_disabled__\\\\(\\\\)';/" "$MIG" > "$TMP/unfixed.sql"
grep -q '__deferred_disabled__' "$TMP/unfixed.sql" || { echo "unfixed 變體沒有改到 c_deferred"; exit 1; }
use_fixed()   { psql -X -q -v ON_ERROR_STOP=1 -1 -d "$DB" -f "$MIG" >/dev/null 2>&1; }
use_unfixed() { psql -X -q -v ON_ERROR_STOP=1 -1 -d "$DB" -f "$TMP/unfixed.sql" >/dev/null 2>&1; }

# 控制連線：握住閘門（session 級 advisory lock），之後由腳本叫它放開
gate_close() {
  rm -f "$TMP/ctrl.in"; mkfifo "$TMP/ctrl.in"
  PGAPPNAME=conc_ctrl psql -X -q -d "$DB" < "$TMP/ctrl.in" > "$TMP/ctrl.log" 2>&1 &
  CTRL_PID=$!
  exec 3>"$TMP/ctrl.in"
  echo "select pg_advisory_lock($GATE);" >&3
  wait_until "select count(*) from pg_locks where locktype = 'advisory' and objid = $GATE and granted" 1
}
gate_open() {
  echo "select pg_advisory_unlock($GATE);" >&3
  echo '\q' >&3
  exec 3>&-
  wait "$CTRL_PID" 2>/dev/null || true
  CTRL_PID=""
}
# 等到 SQL 結果 = 期望值（最多 15 秒）
wait_until() {
  local sql=$1 want=$2 i
  for i in $(seq 1 150); do
    [[ "$(q -c "$sql")" == "$want" ]] && return 0
    sleep 0.1
  done
  echo "等待逾時：$sql（期望 $want，實際 $(q -c "$sql")）"; return 1
}
waiting_on_lock() { echo "select count(*) from pg_stat_activity where datname = '$DB' and application_name = '$1' and wait_event_type = 'Lock'"; }
# 等到背景連線 $1 結束且結束碼為 $2（輪詢 $TMP/<name>.rc，最多 15 秒）；結束碼不同或逾時回傳失敗（log 由呼叫端印）
wait_rc() {
  local name=$1 want=$2 i rc
  for i in $(seq 1 150); do
    if [[ -s "$TMP/$name.rc" ]]; then
      rc=$(cat "$TMP/$name.rc")
      [[ "$rc" == "$want" ]] && return 0
      echo "   !!  $name 結束碼 $rc（期望 $want）"; return 1
    fi
    sleep 0.1
  done
  echo "   !!  等待 $name 結束逾時（期望結束碼 $want）"; return 1
}

# 背景跑一條連線：$1 application_name，$2 SQL；結束碼寫進 $TMP/<name>.rc
session() {
  local name=$1 sql=$2
  ( set +e
    PGAPPNAME=$name psql -X -q -v ON_ERROR_STOP=1 -d "$DB" \
      -c "set lock_timeout = '30s'" -c "begin" -c "set local app.actor = 'conc'" -c "$sql" -c "commit" > "$TMP/$name.log" 2>&1
    echo $? > "$TMP/$name.rc" ) &
}

# 建一條待確認的 Oen 明細（每張金流一列），回傳明細 id（id 由資料庫取下一號；在 $(…) 裡呼叫，失敗要讓整支停下）
new_line() {
  local show=$1 amount=$2 id
  id=$(q -c "select coalesce(max(id), 1000) + 1 from oen_charges") || exit 1
  q >/dev/null <<SQL || exit 1
set app.actor = 'migration';
insert into oen_charges (id, charge_no, created_at_oen, paid_at, charge_type, status, payout_status, gross, fee, refund, net_received, net, raw, source_file)
overriding system value values ($id, 'CONC-$id', '2026-11-01 10:00+08', '2026-11-01 10:00+08', '單筆購買', '已付款', '未撥款', $amount, 30, 0, $amount - 30, $amount - 30, '{}', 'conc');
insert into oen_charge_lines (id, charge_id, line_no, line_type, item_text, qty, list_amount, show_id, map_confidence, tx_category, gross, fee, refund, net, recon_batch)
overriding system value values ($id, $id, 1, 'ticket', '併發', 1, $amount, '$show', '確定', '演出票房', $amount, 30, 0, $amount - 30, '2026-11-20');
SQL
  echo "$id"
}

X=00000000-0000-0000-0000-0000000000c1
Y=00000000-0000-0000-0000-0000000000c2

# 判定：$1 情境名稱，$2 expect=ok|deadlock
judge() {
  local label=$1 expect=$2 rcA rcB dl
  rcA=$(cat "$TMP/conc_pause_A.rc"); rcB=$(cat "$TMP/$B_NAME.rc")
  dl=$(cat "$TMP/conc_pause_A.log" "$TMP/$B_NAME.log" | grep -c 'deadlock detected' || true)
  local consistent
  consistent=$(q -c "select count(*) from (
      with base as (select show_id, excluded_members, extract(year from date) y, amount, date from transactions
                     where deleted_at is null and not (auto_generated and category = '稅務預留')
                       and (amount > 0 or category in ('退款','演出票房','付費會員','商演合作','周邊商品','品牌贊助','其他收入'))),
           e as (select show_id, excluded_members, y, -round(greatest(sum(amount),0)*0.03) amount, max(date) date from base group by 1,2,3
                  having round(greatest(sum(amount),0)*0.03) > 0),
           a as (select show_id, excluded_members, extract(year from date) y, amount, date from transactions
                  where deleted_at is null and auto_generated and category = '稅務預留')
      (select * from e except select * from a) union all (select * from a except select * from e)) d")
  if [[ $expect == ok ]]; then
    if [[ $rcA == 0 && $rcB == 0 && $dl == 0 && $consistent == 0 ]]; then echo "   OK  $label：兩邊都成功、沒有死鎖、預留一致"; return 0; fi
  else
    if [[ $dl -ge 1 && ( $rcA != 0 || $rcB != 0 ) && $consistent == 0 ]]; then echo "   OK  $label：如預期出現死鎖（A=$rcA B=$rcB），回滾後預留仍一致"; return 0; fi
  fi
  echo "   !!  $label：預期 $expect，實際 A=$rcA B=$rcB deadlock=$dl 不一致=$consistent"
  sed 's/^/      A| /' "$TMP/conc_pause_A.log"; sed 's/^/      B| /' "$TMP/$B_NAME.log"
  return 1
}

# 情境 1：oen_approve，A 明細 甲→乙、B 明細 乙→甲；兩邊都在第一筆寫入後停在閘門
scenario_oen() {
  local expect=$1 a1 a2 b1 b2
  a1=$(new_line $X 1000) && a2=$(new_line $Y 1000) && b1=$(new_line $Y 2000) && b2=$(new_line $X 2000) || return 1
  B_NAME=conc_pause_B
  rm -f "$TMP"/conc_*.rc
  gate_close
  session conc_pause_A "select finance_oen_approve('[{\"line_id\":$a1},{\"line_id\":$a2}]'::jsonb, 'A')"
  wait_until "$(waiting_on_lock conc_pause_A)" 1
  session conc_pause_B "select finance_oen_approve('[{\"line_id\":$b1},{\"line_id\":$b2}]'::jsonb, 'B')"
  wait_until "$(waiting_on_lock conc_pause_B)" 1
  gate_open
  wait
  # 前提：四條明細都是這次新增、核准後都要是 booked（避免情境本身沒跑到）
  if [[ $expect == ok && "$(q -c "select count(*) from oen_charge_lines where id in ($a1,$a2,$b1,$b2) and booking_status = 'booked'")" != 4 ]]; then
    echo "   !!  oen_approve：四條明細沒有全部核准"; return 1
  fi
  judge "oen_approve 明細順序相反" "$expect"
}

# 情境 2：finance_import_transactions，A 的甲全是重複（略過）、乙是新列；B 甲乙都有新列。只有 A 停在閘門
scenario_import() {
  local expect=$1 k
  k=$(q -c "select count(*) from transactions") || return 1
  q >/dev/null -c "set app.actor = 'migration'" \
    -c "select finance_import_transactions('[{\"show_id\":\"$X\",\"category\":\"演出票房\",\"amount\":1000,\"date\":\"2026-11-01\",\"oen_key\":\"oen:CONC-DUP-$k:income\"}]'::jsonb)"
  B_NAME=conc_B
  rm -f "$TMP"/conc_*.rc
  gate_close
  session conc_pause_A "select finance_import_transactions('[{\"show_id\":\"$Y\",\"category\":\"演出票房\",\"amount\":100,\"date\":\"2026-11-02\",\"oen_key\":\"oen:CONC-A-$k:income\"},
                                                            {\"show_id\":\"$X\",\"category\":\"演出票房\",\"amount\":1000,\"date\":\"2026-11-01\",\"oen_key\":\"oen:CONC-DUP-$k:income\"}]'::jsonb)"
  wait_until "$(waiting_on_lock conc_pause_A)" 1
  session conc_B "select finance_import_transactions('[{\"show_id\":\"$X\",\"category\":\"演出票房\",\"amount\":200,\"date\":\"2026-11-03\",\"oen_key\":\"oen:CONC-B1-$k:income\"},
                                                      {\"show_id\":\"$Y\",\"category\":\"演出票房\",\"amount\":300,\"date\":\"2026-11-03\",\"oen_key\":\"oen:CONC-B2-$k:income\"}]'::jsonb)"
  # 修正後 B 不會被擋（A 停住時沒握任何專案的鎖）：開閘前要求 B 已經成功做完（rc 檔存在且為 0）。
  # 修正前 B 會卡在 A 握著的乙：等到 B 真的在等鎖才開閘。兩種模式分開判斷，不用「不存在或在等鎖」。
  local gate_ok=0
  if [[ $expect == ok ]]; then
    wait_rc conc_B 0 || gate_ok=1
  else
    wait_until "$(waiting_on_lock conc_B)" 1 || gate_ok=1
  fi
  gate_open
  wait
  if [[ $gate_ok != 0 ]]; then
    echo "   !!  import 部分略過：開閘前 B 沒有到達預期狀態（預期 $expect）"
    sed 's/^/      A| /' "$TMP/conc_pause_A.log"; sed 's/^/      B| /' "$TMP/conc_B.log"
    return 1
  fi
  judge "import 部分略過" "$expect"
}

fail=0
for run in $(seq 1 "$RUNS"); do
  echo "== 併發測試第 $run 次"
  echo "  -- 修正後（0021 現行版）"
  use_fixed
  scenario_oen ok || fail=1
  scenario_import ok || fail=1
  echo "  -- 修正前（延後清單拿掉：每個語句結束就取鎖）"
  use_unfixed
  scenario_oen deadlock || fail=1
  scenario_import deadlock || fail=1
  use_fixed
done
if [[ $fail == 0 ]]; then echo "CONCURRENCY TESTS PASSED"; else echo "CONCURRENCY TESTS FAILED"; exit 1; fi
