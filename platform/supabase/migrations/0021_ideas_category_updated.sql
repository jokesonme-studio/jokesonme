-- 最後更新：2026-12-14 14:30（台北時間）
-- 誰幫忙的：看笑小柏 worker（Claude Opus 5.5）
-- 修改摘要：筆記分類改成可自訂：新增 idea_categories 分類表（預塞看笑營運、名稱唯一、1～20 字、不能和系統保留名撞名、RLS＋稽核、不給 DELETE），ideas.category 改用外鍵指到分類表；updated_at＋trigger 不變，trigger 函式收回 public 執行權限。
--
-- 0021 筆記頁改版（change notes-claude-tools-and-filter；spec idea-library、claude-ticket-tools）
-- 筆記分類：有掛演出＝演出筆記；沒掛演出時 category 可以是「看笑營運」或成員自訂的分類；null＝未分類筆記。
-- 分類只能新增，暫不提供改名／刪除（沒有 DELETE 權限；外鍵 on update cascade 留給日後改名用）。
-- 名稱檢查（trim、長度、保留名）在 lib/note-filter.ts 的 validateCategoryName 會先擋一次，這裡是第二道。
-- 保留名：演出筆記、未分類筆記、全部、全部筆記、已封存、未分演出、其他、其他筆記（舊參數），以及演出類別看我笑話、現代問題維修中心、專場。
do $$ begin perform set_config('app.actor', 'migration', true); end $$;

create table if not exists idea_categories (
  id         uuid primary key default gen_random_uuid(),
  name       text not null unique
             check (name = btrim(name) and char_length(name) between 1 and 20)
             check (name not in ('演出筆記', '未分類筆記', '全部', '全部筆記', '已封存', '未分演出', '其他', '其他筆記',
                                 '看我笑話', '現代問題維修中心', '專場')),
  created_by text not null,                          -- 'user:<LINE userId>' 或 'system:seed'
  created_at timestamptz not null default now()
);

alter table idea_categories enable row level security;
revoke all on idea_categories from public, anon, authenticated, service_role;
grant select, insert on idea_categories to service_role;   -- 不給 UPDATE／DELETE／TRUNCATE：分類只能新增
-- 稽核：只掛一次（這支 migration 可以重跑，例如 test:db 驗證回填時會再套用一次）
do $$
begin
  if not exists (select 1 from pg_trigger where tgname = 'audit_row' and tgrelid = 'idea_categories'::regclass) then
    perform attach_audit('idea_categories');
  end if;
end $$;

-- 寫入資料都包在 do 區塊裡先設 actor：db:migrate 是整支一個交易，test:db 則是一句一個交易。
do $$
begin
  perform set_config('app.actor', 'migration', true);
  insert into idea_categories (name, created_by) values ('看笑營運', 'system:seed') on conflict (name) do nothing;
end $$;

-- ideas.category：null＝未分類筆記；有值必須是分類表裡的名稱（外鍵）。
alter table ideas add column if not exists category text;
alter table ideas drop constraint if exists ideas_category_check;
alter table ideas drop constraint if exists ideas_category_fkey;
alter table ideas add constraint ideas_category_fkey
  foreign key (category) references idea_categories (name) on update cascade;
create index if not exists ideas_category_idx on ideas (category) where category is not null;

-- 最後更新時間：既有資料回填成建立時間；之後每次 update 由 trigger 寫 now()。
alter table ideas add column if not exists updated_at timestamptz;
do $$
begin
  perform set_config('app.actor', 'migration', true);
  update ideas set updated_at = created_at where updated_at is null;
end $$;
alter table ideas alter column updated_at set not null;
alter table ideas alter column updated_at set default now();

create or replace function ideas_touch_updated_at() returns trigger
language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end $$;
revoke execute on function ideas_touch_updated_at() from public;

drop trigger if exists ideas_touch_updated_at on ideas;
create trigger ideas_touch_updated_at before update on ideas
  for each row execute function ideas_touch_updated_at();

create index if not exists ideas_updated_idx on ideas (updated_at desc) where archived_at is null;

insert into _migrations (name) values ('0021_ideas_category_updated') on conflict do nothing;
