-- 0023 射程範圍帳戶對帳（change account-reconciliation；Jesse 2026-12-25 要求）
-- 最後更新：2026-12-25（Cub／Claude Code（Claude Opus 5.6））
-- 修改摘要：
--   射程範圍的銀行帳戶同時放「看我笑話工作室」和「支薪好友」（傑哥＋柏文）的錢，財務總覽要能拆開。缺兩項資料：
--   1. settlements.pool：這筆出款付的是哪一邊的錢。studio = 看我笑話工作室（預設），duo = 支薪好友，只有傑哥、柏文能用。
--   2. transactions.cash_pending：帳上已登記、但錢還沒進出帳戶（收入未入帳、支出未付款）。只影響帳戶對帳，不影響損益與分潤。
--   不改任何金額；回填只有「備註已寫明」的列。

do $$ begin perform set_config('lock_timeout', '5s', true); end $$;

alter table settlements add column if not exists pool text not null default 'studio';
alter table settlements drop constraint if exists settlements_pool_check;
alter table settlements add constraint settlements_pool_check
  check (pool = 'studio' or (pool = 'duo' and member in ('傑哥', '柏文')));
comment on column settlements.pool is '這筆出款付的是哪一邊的錢：studio = 看我笑話工作室、duo = 支薪好友（只限傑哥、柏文）。帳戶對帳用，不影響成員分潤';

alter table transactions add column if not exists cash_pending boolean not null default false;
comment on column transactions.cash_pending is '已登記但錢還沒進出射程範圍帳戶。帳戶對帳用，不影響損益、分潤與稅務預留';

-- 回填會觸發 audit trigger，要先設 actor（跟 0009、0015、0016 一樣）
do $$
begin
  perform set_config('app.actor', 'migration', true);
  update settlements set pool = 'duo'
   where pool = 'studio' and deleted_at is null and member in ('傑哥', '柏文') and notes like '支薪好友%';
  update transactions set cash_pending = true
   where not cash_pending and deleted_at is null and not auto_generated and advanced_by is null and oen_key is null and notes like '%尚未入帳%';
end $$;

insert into _migrations (name) values ('0023_account_reconciliation') on conflict do nothing;
