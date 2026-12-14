-- 最後更新：2026-12-14 14:40（台北時間）
-- 誰幫忙的：看笑小柏 worker（Claude Opus 5.5）
-- 修改摘要：新增 0021 的資料庫測試：分類表 idea_categories（種子、名稱規則、唯一、保留名、權限、稽核）、ideas.category 外鍵、updated_at 回填與 trigger、trigger 函式收回 public 執行權限。
--
-- 本機資料庫測試：筆記分類與最後更新時間（change notes-claude-tools-and-filter；migration 0021_ideas_category_updated）
\set ON_ERROR_STOP on

-- 種子：看笑營運已經在分類表裡
do $$
begin
  if not exists (select 1 from idea_categories where name = '看笑營運' and created_by = 'system:seed') then
    raise exception 'FAIL: 看笑營運 should be seeded';
  end if;
end $$;

-- 沒有 actor 不能新增分類
do $$
begin
  begin
    insert into idea_categories (name, created_by) values ('無 actor', 'x');
    raise exception 'FAIL: category insert without actor succeeded';
  exception when others then
    if sqlerrm not like 'audit: missing actor%' then raise; end if;
  end;
end $$;

begin;
set local app.actor = 'user:U_a';

-- 分類名稱規則：前後不能有空白、1～20 字、不能和系統保留名撞名、不能重複
do $$
declare
  reserved text;
begin
  begin
    insert into idea_categories (name, created_by) values ('', 'user:U_a');
    raise exception 'FAIL: empty category accepted';
  exception when check_violation then null;
  end;
  begin
    insert into idea_categories (name, created_by) values ('   ', 'user:U_a');
    raise exception 'FAIL: blank category accepted';
  exception when check_violation then null;
  end;
  begin
    insert into idea_categories (name, created_by) values (' 募資 ', 'user:U_a');
    raise exception 'FAIL: untrimmed category accepted';
  exception when check_violation then null;
  end;
  begin
    insert into idea_categories (name, created_by) values (repeat('字', 21), 'user:U_a');
    raise exception 'FAIL: 21-char category accepted';
  exception when check_violation then null;
  end;
  foreach reserved in array array['演出筆記', '未分類筆記', '全部', '全部筆記', '已封存', '未分演出', '其他', '其他筆記', '看我笑話', '現代問題維修中心', '專場'] loop
    begin
      insert into idea_categories (name, created_by) values (reserved, 'user:U_a');
      raise exception 'FAIL: reserved category % accepted', reserved;
    exception when check_violation then null;
    end;
  end loop;
  begin
    insert into idea_categories (name, created_by) values ('看笑營運', 'user:U_a');
    raise exception 'FAIL: duplicate category accepted';
  exception when unique_violation then null;
  end;
  -- 20 字可以；一般自訂分類可以
  insert into idea_categories (name, created_by) values (repeat('字', 20), 'user:U_a');
  insert into idea_categories (name, created_by) values ('募資', 'user:U_a');
  if (select count(*) from audit_log where table_name = 'idea_categories' and actor = 'user:U_a' and op = 'INSERT') < 2 then
    raise exception 'FAIL: idea_categories inserts should be audited';
  end if;
end $$;

-- ideas.category：只收 null 或分類表裡的名稱
do $$
begin
  begin
    insert into ideas (text, category) values ('不存在的分類', '沒有這個分類');
    raise exception 'FAIL: unknown category accepted';
  exception when foreign_key_violation then null;
  end;
  begin
    insert into ideas (text, category) values ('保留名當分類', '演出筆記');
    raise exception 'FAIL: reserved name accepted as ideas.category';
  exception when foreign_key_violation then null;
  end;
  insert into ideas (text, category) values ('未分類', null);
  insert into ideas (text, category) values ('營運', '看笑營運');
  insert into ideas (text, category) values ('自訂', '募資');
  if (select count(*) from ideas where text in ('未分類', '營運', '自訂')) <> 3 then
    raise exception 'FAIL: valid categories should be accepted';
  end if;
end $$;

-- updated_at：新增時等於 created_at；update 內容後由 trigger 自動前進
do $$
declare
  nid uuid;
  t   timestamptz;
begin
  insert into ideas (text) values ('新筆記') returning id into nid;
  if (select updated_at <> created_at from ideas where id = nid) then
    raise exception 'FAIL: new idea updated_at should equal created_at';
  end if;
  insert into ideas (text, created_at, updated_at) values ('舊筆記', '2026-01-01T00:00:00Z', '2026-01-01T00:00:00Z') returning id into nid;
  update ideas set text = '舊筆記改過' where id = nid;
  select updated_at into t from ideas where id = nid;
  if t <= '2026-01-01T00:00:00Z'::timestamptz or t <> now() then
    raise exception 'FAIL: updated_at should move forward on update, got %', t;
  end if;
  -- 就算 update 時硬塞舊時間，trigger 也會改成 now()
  update ideas set text = '再改', updated_at = '2020-01-01T00:00:00Z' where id = nid;
  if (select updated_at from ideas where id = nid) <> now() then
    raise exception 'FAIL: trigger should overwrite updated_at';
  end if;
  if (select created_at from ideas where id = nid) <> '2026-01-01T00:00:00Z'::timestamptz then
    raise exception 'FAIL: created_at should not change';
  end if;
end $$;
rollback;

-- 回填：模擬 0021 之前就存在、沒有 updated_at 的筆記，重新套用 0021 後 updated_at = created_at
begin;
set local app.actor = 'migration';
alter table ideas alter column updated_at drop not null;
drop trigger ideas_touch_updated_at on ideas;   -- 0021 之前還沒有這個 trigger
insert into ideas (id, text, created_at, updated_at)
  values ('00000000-0000-4000-8000-000000000021', '舊資料', '2025-05-05T05:05:05Z', null);
\i supabase/migrations/0021_ideas_category_updated.sql
do $$
begin
  if (select updated_at from ideas where id = '00000000-0000-4000-8000-000000000021') is distinct from '2025-05-05T05:05:05Z'::timestamptz then
    raise exception 'FAIL: backfill should set updated_at = created_at';
  end if;
  if (select attnotnull from pg_attribute where attrelid = 'ideas'::regclass and attname = 'updated_at') is not true then
    raise exception 'FAIL: updated_at should be not null after migration';
  end if;
  if not exists (select 1 from pg_trigger where tgrelid = 'ideas'::regclass and tgname = 'ideas_touch_updated_at') then
    raise exception 'FAIL: 0021 should recreate ideas_touch_updated_at';
  end if;
  if (select count(*) from pg_trigger where tgrelid = 'idea_categories'::regclass and tgname = 'audit_row') <> 1 then
    raise exception 'FAIL: re-running 0021 should not attach audit twice';
  end if;
end $$;
rollback;

-- 權限：RLS 開啟；service_role 只能讀與新增分類（不能改、不能刪）；trigger 函式收回 public 執行權限
do $$
begin
  if not (select relrowsecurity from pg_class where oid = 'idea_categories'::regclass) then
    raise exception 'FAIL: idea_categories RLS should be enabled';
  end if;
  if not has_table_privilege('service_role', 'idea_categories', 'select')
     or not has_table_privilege('service_role', 'idea_categories', 'insert') then
    raise exception 'FAIL: service_role should select/insert idea_categories';
  end if;
  if has_table_privilege('service_role', 'idea_categories', 'update')
     or has_table_privilege('service_role', 'idea_categories', 'delete')
     or has_table_privilege('service_role', 'idea_categories', 'truncate') then
    raise exception 'FAIL: service_role should not update/delete/truncate idea_categories';
  end if;
  if has_function_privilege('anon', 'ideas_touch_updated_at()', 'execute')
     or has_function_privilege('authenticated', 'ideas_touch_updated_at()', 'execute') then
    raise exception 'FAIL: ideas_touch_updated_at should not be executable by public';
  end if;
end $$;

set role service_role;
do $$
begin
  begin delete from idea_categories; raise exception 'FAIL: service_role delete idea_categories succeeded';
  exception when insufficient_privilege then null; end;
  begin update idea_categories set name = 'x'; raise exception 'FAIL: service_role update idea_categories succeeded';
  exception when insufficient_privilege then null; end;
end $$;
reset role;

set role anon;
do $$
begin
  begin perform 1 from idea_categories; raise exception 'FAIL: anon can read idea_categories';
  exception when insufficient_privilege then null; end;
  begin insert into idea_categories (name, created_by) values ('x', 'x'); raise exception 'FAIL: anon can insert idea_categories';
  exception when insufficient_privilege then null; end;
end $$;
reset role;

set role authenticated;
do $$
begin
  begin perform 1 from idea_categories; raise exception 'FAIL: authenticated can read idea_categories';
  exception when insufficient_privilege then null; end;
end $$;
reset role;
\echo 'IDEAS CATEGORY TESTS PASSED'
