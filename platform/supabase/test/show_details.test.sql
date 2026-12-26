-- 本機資料庫測試：演出的開演時間、場地、籌備階段（0024）
\set ON_ERROR_STOP on
begin;
set local app.actor = 'migration';
insert into shows (name) values ('0024 測試演出');
commit;
do $$
declare s shows; n int; bad text;
begin
  select * into s from shows where name = '0024 測試演出';
  if s.start_time is not null or s.venue is not null or s.stage is not null then raise exception 'FAIL: 沒填的欄位應該是空的'; end if;

  perform set_config('app.actor', 'user:tester', true);
  update shows set start_time = '19:30', venue = '示範劇場', stage = 'preparing' where id = s.id;
  select count(*) into n from audit_log where table_name = 'shows' and row_id = s.id::text and actor = 'user:tester' and op = 'UPDATE' and new_values->>'stage' = 'preparing' and new_values->>'venue' = '示範劇場' and old_values->>'stage' is null;
  if n <> 1 then raise exception 'FAIL: 操作紀錄應該有 1 筆，實際 %', n; end if;

  foreach bad in array array['show_day', 'wrap_up', '', '售票'] loop
    begin
      update shows set stage = bad where id = s.id;
      raise exception 'FAIL: 不合法的階段「%」被接受', bad;
    exception when check_violation then null; end;
  end loop;
  foreach bad in array array['', '  ', repeat('字', 61)] loop
    begin
      update shows set venue = bad where id = s.id;
      raise exception 'FAIL: 不合法的場地（% 字）被接受', char_length(bad);
    exception when check_violation then null; end;
  end loop;
  update shows set venue = repeat('字', 60), stage = 'on_sale' where id = s.id; -- 剛好 60 字可以

  select * into s from shows where id = s.id;
  if s.stage <> 'on_sale' or s.name <> '0024 測試演出' then raise exception 'FAIL: 被拒絕的修改不應該留下影響'; end if;
  if exists (select 1 from shows where id <> s.id and (stage is not null or venue is not null or start_time is not null)) then raise exception 'FAIL: 其他演出被動到'; end if;
end $$;
\echo 'SHOW DETAILS TESTS PASSED'
