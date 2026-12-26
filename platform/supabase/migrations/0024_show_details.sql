-- 0024 演出的開演時間、場地與籌備階段（change platform-bubble-redesign；spec show-management「Show start time, venue and preparation stage」）
-- 三欄都可以留空，既有演出不動。階段只存演出前的三個；「演出」「收尾」由日期推算，不寫進資料庫。
-- shows 已有 audit trigger 與既有的權限設定，新欄位自動沿用。部署順序：先套用這支，再部署程式。
do $$ begin perform set_config('app.actor', 'migration', true); end $$;
alter table shows add column if not exists start_time time;
alter table shows add column if not exists venue text;
alter table shows add column if not exists stage text;
alter table shows drop constraint if exists shows_venue_check;
alter table shows add constraint shows_venue_check check (venue is null or (venue = btrim(venue) and char_length(venue) between 1 and 60));
alter table shows drop constraint if exists shows_stage_check;
alter table shows add constraint shows_stage_check check (stage is null or stage in ('ideation', 'preparing', 'on_sale'));

insert into _migrations (name) values ('0024_show_details') on conflict do nothing;
