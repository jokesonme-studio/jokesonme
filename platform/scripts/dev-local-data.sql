-- 本機假資料（只給 scripts/dev-local.mjs 用）：八位假成員、演出、收支、待辦、行程。金額與內容全部是編的。
-- 固定 id，已經有就跳過；日期跟著今天走，畫面才會同時有逾期、快到期與之後的項目。
set local app.actor = 'dev-seed';
do $$ begin
  if current_database() !~ '^jokesonme_' then raise exception '只能在本機 jokesonme_* 資料庫執行'; end if;
end $$;

insert into users (id, display_name, member_name, role, status, approved_at)
select 'fake-' || n, m, m, 'member', 'approved', now()
from unnest(array['傑哥','柏文','巧達','芭樂','又又','兔子','大弋','竹節蟲']) with ordinality as t(m, n)
on conflict (id) do nothing;

insert into shows (id, name, type, series, kind, performance_date) values
 ('00000000-0000-4000-8000-0000000000b1', '示範冬季月號', 'monthly', '看我笑話', 'performance', current_date + 12),
 ('00000000-0000-4000-8000-0000000000b2', '示範專場：超級無敵長的演出名稱要怎麼換行才不會破版', 'special', '專場', 'performance', current_date + 40),
 ('00000000-0000-4000-8000-0000000000b3', '示範維修中心 2 月號', 'monthly', '現代問題維修中心', 'performance', current_date + 61),
 ('00000000-0000-4000-8000-0000000000b4', '示範秋季月號', 'monthly', '看我笑話', 'performance', current_date - 35),
 ('00000000-0000-4000-8000-0000000000b5', '示範校園場', 'other', '看我笑話', 'performance', null)
on conflict (id) do nothing;
update shows set start_time = '19:30', venue = '示範小劇場', stage = 'on_sale' where id = '00000000-0000-4000-8000-0000000000b1' and venue is null;
insert into shows (id, name, kind) values ('00000000-0000-4000-8000-0000000000b9', '示範行政雜項', 'ledger') on conflict (id) do nothing;

insert into transactions (id, show_id, category, notes, amount, advanced_by, excluded_members, date, recorded_by, sort_order)
select ('00000000-0000-4000-8000-' || lpad(to_hex(49152 + n), 12, '0'))::uuid,
  (array['00000000-0000-4000-8000-0000000000b1','00000000-0000-4000-8000-0000000000b4','00000000-0000-4000-8000-0000000000b3','00000000-0000-4000-8000-0000000000b9'])[1 + n % 4]::uuid,
  (array['演出票房','場地租借','周邊商品','付費會員','工作人員','品牌贊助','設備道具'])[1 + n % 7],
  (array['假票房','假場租','假周邊','假會員','假工讀費，這一筆的備註故意寫得很長，用來確認清單在手機上會收成兩行而不會把金額擠出去','假贊助','假道具'])[1 + n % 7],
  (array[182000,-61000,16400,29900,-28800,145000,-13500])[1 + n % 7] + n * 11,
  case when n % 7 in (4, 6) then (array['柏文','芭樂','兔子'])[1 + n % 3] end,
  case when n % 9 = 0 then array['巧達','大弋'] else '{}'::text[] end,
  least(current_date, date_trunc('year', current_date)::date + (n * 8) % 360), '柏文', 900000 + n
from generate_series(1, 44) n
on conflict (id) do nothing;

-- 七位數支出：確認大金額在手機上不會衝出卡片
insert into transactions (id, show_id, category, notes, amount, date, recorded_by, sort_order) values
 ('00000000-0000-4000-8000-00000000c0ff', '00000000-0000-4000-8000-0000000000b9', '設備道具', '假大額設備', -1234567, current_date - 20, '柏文', 900099)
on conflict (id) do nothing;

insert into settlements (id, member, amount, date, notes, sort_order, for_year)
select ('00000000-0000-4000-8000-' || lpad(to_hex(53248 + n), 12, '0'))::uuid, m, 5000 + n * 120, date_trunc('year', current_date)::date + 60, '假出款', 900000 + n, extract(year from current_date)::int
from unnest(array['柏文','巧達','芭樂','又又','兔子']) with ordinality t(m, n)
on conflict (id) do nothing;

insert into todos (id, title, show_id, due_date, source, created_by, done_at, done_by) values
 ('00000000-0000-4000-8000-0000000000e1', '確認示範場地合約', '00000000-0000-4000-8000-0000000000b1', current_date - 5, 'manual', 'dev-member', null, null),
 ('00000000-0000-4000-8000-0000000000e2', '示範：測試投影機與收音，順便確認現場的延長線夠不夠長', '00000000-0000-4000-8000-0000000000b1', current_date + 2, 'template', 'dev-member', null, null),
 ('00000000-0000-4000-8000-0000000000e3', '示範：寄公關票名單', '00000000-0000-4000-8000-0000000000b1', current_date + 13, 'manual', 'dev-member', null, null),
 ('00000000-0000-4000-8000-0000000000e4', '示範：回覆廠商', null, null, 'manual', 'dev-member', null, null),
 ('00000000-0000-4000-8000-0000000000e5', '示範：已經做完的事', '00000000-0000-4000-8000-0000000000b1', current_date - 8, 'manual', 'dev-member', now(), 'dev-member'),
 ('00000000-0000-4000-8000-0000000000e6', '示範：專場主視覺', '00000000-0000-4000-8000-0000000000b2', current_date + 20, 'manual', 'dev-member', null, null)
on conflict (id) do nothing;
insert into todo_assignees (todo_id, user_id) values
 ('00000000-0000-4000-8000-0000000000e1', 'dev-member'), ('00000000-0000-4000-8000-0000000000e2', 'dev-member'),
 ('00000000-0000-4000-8000-0000000000e3', 'fake-2'), ('00000000-0000-4000-8000-0000000000e4', 'dev-member'), ('00000000-0000-4000-8000-0000000000e1', 'dev-admin')
on conflict do nothing;

update ideas set show_id = '00000000-0000-4000-8000-0000000000b1', category = null
 where id in ('00000000-0000-4000-8000-00000000a005', '00000000-0000-4000-8000-00000000a006') and show_id is null;

insert into internal_events (id, event_date, event_time, title, notes, created_by) values
 ('00000000-0000-4000-8000-0000000000f1', current_date, '19:30', '示範排練', '假行程', 'dev-member'),
 ('00000000-0000-4000-8000-0000000000f2', current_date + 3, null, '示範：很長的行程名稱用來看月曆格子會不會破', '', 'dev-member'),
 ('00000000-0000-4000-8000-0000000000f3', current_date - 6, '14:00', '示範會議', '', 'dev-member')
on conflict (id) do nothing;

update dev_tickets set status = 'review', owner_id = 'dev-admin' where id = '00000000-0000-4000-8000-00000000d001' and status = 'open';

-- Oen 明細：三筆待確認（一筆有退款、一筆對不到演出），加十二個月的假會員扣款給付費會員圖
insert into oen_charges (id, charge_no, created_at_oen, paid_at, charge_type, status, payout_status, member_plan, gross, fee, refund, net_received, net, raw, source_file)
overriding system value
select 990000 + n, 'FAKE-' || n, now() - interval '3 days', now() - interval '3 days', '單筆購買', '付款成功', '未撥款', null, g, f, r, g - f, g - f - r, '{}'::jsonb, 'fake'
from (values (1, 1000, 35, 0), (2, 1500, 50, 500), (3, 300, 10, 0)) v(n, g, f, r)
on conflict (id) do nothing;
insert into oen_charge_lines (id, charge_id, line_no, line_type, item_text, qty, list_amount, show_id, map_confidence, tx_category, gross, fee, refund, net)
overriding system value values
 (990001, 990001, 1, 'ticket', '示範票券', 1, 1000, '00000000-0000-4000-8000-0000000000b2', '確定', '演出票房', 1000, 35, 0, 965),
 (990002, 990002, 1, 'ticket', '示範票券（部分退款）', 1, 1500, '00000000-0000-4000-8000-0000000000b2', '推測', '演出票房', 1500, 50, 500, 950),
 (990003, 990003, 1, 'ticket', '對不到演出的示範票', 1, 300, null, '對不到', '演出票房', 300, 10, 0, 290)
on conflict (id) do nothing;
insert into oen_charges (id, charge_no, created_at_oen, paid_at, charge_type, status, payout_status, member_plan, gross, fee, refund, net_received, net, raw, source_file)
overriding system value
select 991000 + m * 20 + k, 'FAKE-M' || m || '-' || k, d, d, '定期定額', '付款成功', '已撥款', '示範方案', g, 5, 0, g - 5, g - 5, '{}'::jsonb, 'fake'
from generate_series(0, 11) m, generate_series(1, 14) k,
 lateral (select date_trunc('month', now()) - (m || ' months')::interval + interval '1 day 3 hours' as d, case when k <= 2 then 1699 else 149 end as g) x
where k <= 5 + (12 - m) % 9
on conflict (id) do nothing;
insert into oen_charge_lines (id, charge_id, line_no, line_type, item_text, qty, list_amount, show_id, map_confidence, tx_category, gross, fee, refund, net, booking_status)
overriding system value
select id, id, 1, 'membership', '示範會員', 1, gross, null, '不適用', '付費會員', gross, fee, 0, net, 'historical' from oen_charges where id >= 991000 and id < 992000
on conflict (id) do nothing;
