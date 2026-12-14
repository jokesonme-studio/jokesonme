-- 最後更新：2026-12-14 08:06（台北時間）
-- 誰幫忙的：看笑小柏 worker（Antigravity）
-- 修改摘要：精簡 0021 migration：拿掉 image_url 與廠商資訊，只保留非演出分類（看笑營運）與最後更新時間（updated_at）及更新觸發器。
-- 0021 ideas 筆記頁改版最小 schema 擴充（保留 nullable／預設值，不影響既有 LINE Bot 與 Claude API 寫入）。
do $$ begin perform set_config('app.actor', 'migration', true); end $$;

alter table ideas add column if not exists category text;
alter table ideas drop constraint if exists ideas_category_check;
alter table ideas add constraint ideas_category_check
  check (category is null or category in ('看笑營運'));

alter table ideas add column if not exists updated_at timestamptz;
update ideas set updated_at = created_at where updated_at is null;
alter table ideas alter column updated_at set not null;
alter table ideas alter column updated_at set default now();

create or replace function ideas_touch_updated_at() returns trigger
language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end $$;

drop trigger if exists ideas_touch_updated_at on ideas;
create trigger ideas_touch_updated_at before update on ideas
  for each row execute function ideas_touch_updated_at();

create index if not exists ideas_updated_idx on ideas (updated_at desc) where archived_at is null;

insert into _migrations (name) values ('0021_ideas_category_updated') on conflict do nothing;
