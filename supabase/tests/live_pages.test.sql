-- supabase/tests/live_pages.test.sql
-- pgTAP: open pages are told when something in their room, or on their own
-- plan or shopping list, has changed: once for each change, without saying what, and no one else.
--
-- Run with:  supabase test db
-- (see rooms_rls.test.sql for how a user is simulated)
begin;
select plan(35);

insert into auth.users (
  instance_id, id, aud, role, email, encrypted_password,
  email_confirmed_at, created_at, updated_at,
  raw_app_meta_data, raw_user_meta_data,
  confirmation_token, email_change, email_change_token_new, recovery_token
)
select '00000000-0000-0000-0000-000000000000', id::uuid, 'authenticated', 'authenticated', email, '',
  now(), now(), now(), '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb, '', '', '', ''
from (values
  ('a5000000-0000-0000-0000-000000000001', 'live-owner@test.com'),
  ('b5000000-0000-0000-0000-000000000002', 'live-member@test.com'),
  ('c5000000-0000-0000-0000-000000000003', 'live-outsider@test.com')) as u(id, email);

-- What the open pages have been told since this was last asked: "room 1 x2" is
-- twice on room 1's channel. (The channels of anything else in this database
-- aren't counted.)
create temp table already (id uuid);
grant all on already to public;
create function pg_temp.told() returns text language sql as $$
  with new_ones as (
    select m.id, m.topic from realtime.messages m
    where m.topic like any (array['room:_5000000-%', 'plan:_5000000-%']) and m.id not in (select id from already)
  ), noted as (insert into already select id from new_ones), counted as (
    select case topic
      when 'room:d5000000-0000-0000-0000-000000000001' then 'room 1'
      when 'room:d5000000-0000-0000-0000-000000000002' then 'room 2'
      when 'plan:a5000000-0000-0000-0000-000000000001' then 'owner''s plan'
      else topic end || ' x' || count(*) as said
    from new_ones group by topic
  )
  select coalesce(string_agg(said, ', ' order by said), 'nothing') from counted
$$;

insert into public.rooms (id, name, owner_id) values
  ('d5000000-0000-0000-0000-000000000001', 'One', 'a5000000-0000-0000-0000-000000000001'),
  ('d5000000-0000-0000-0000-000000000002', 'Two', 'a5000000-0000-0000-0000-000000000001');
select pg_temp.told();

-- ============ what is told, and how often ============
insert into public.room_members (room_id, user_id, role)
  values ('d5000000-0000-0000-0000-000000000001', 'b5000000-0000-0000-0000-000000000002', 'member');
select is( pg_temp.told(), 'room 1 x1', 'someone joins a room' );
insert into public.shopping_list_items (id, user_id, room_id, name)
  values ('e5000000-0000-0000-0000-000000000001', 'a5000000-0000-0000-0000-000000000001', 'd5000000-0000-0000-0000-000000000001', 'milk');
select is( pg_temp.told(), 'room 1 x1', 'an item is added to its list' );
update public.shopping_list_items set checked = true where id = 'e5000000-0000-0000-0000-000000000001';
select is( pg_temp.told(), 'room 1 x1', 'and ticked' );
delete from public.shopping_list_items where id = 'e5000000-0000-0000-0000-000000000001';
select is( pg_temp.told(), 'room 1 x1', 'and taken off' );
insert into public.shopping_list_items (user_id, room_id, name)
  select 'a5000000-0000-0000-0000-000000000001', 'd5000000-0000-0000-0000-000000000001', 'item ' || n from generate_series(1, 30) n;
select is( pg_temp.told(), 'room 1 x1', 'thirty at once are one change' );
update public.shopping_list_items set checked = true where room_id = 'd5000000-0000-0000-0000-000000000001';
select is( pg_temp.told(), 'room 1 x1', 'so is ticking them all' );
delete from public.shopping_list_items where room_id = 'd5000000-0000-0000-0000-000000000001';
select is( pg_temp.told(), 'room 1 x1', 'and clearing the list' );
delete from public.shopping_list_items where room_id = 'd5000000-0000-0000-0000-000000000001';
select is( pg_temp.told(), 'nothing', 'but not clearing it when it''s empty' );

insert into public.recipes (id, user_id, room_id, title)
  values ('f5000000-0000-0000-0000-000000000001', 'a5000000-0000-0000-0000-000000000001', 'd5000000-0000-0000-0000-000000000001', 'Stew');
select is( pg_temp.told(), 'room 1 x1', 'a recipe is added' );
update public.recipes set room_id = 'd5000000-0000-0000-0000-000000000002' where id = 'f5000000-0000-0000-0000-000000000001';
select is( pg_temp.told(), 'room 1 x1, room 2 x1', 'one that moves to another room is news in both' );
insert into public.meal_plan_entries (id, user_id, room_id, recipe_id, plan_date, meal_slot, servings)
  values ('95000000-0000-0000-0000-000000000001', 'a5000000-0000-0000-0000-000000000001', 'd5000000-0000-0000-0000-000000000002', 'f5000000-0000-0000-0000-000000000001', '2026-12-28', 'lunch', 2);
select is( pg_temp.told(), 'room 2 x1', 'a meal is planned' );
insert into public.room_invites (room_id, email, invited_by)
  values ('d5000000-0000-0000-0000-000000000002', 'live-outsider@test.com', 'a5000000-0000-0000-0000-000000000001');
select is( pg_temp.told(), 'room 2 x1', 'someone is invited' );
update public.rooms set name = 'Second' where id = 'd5000000-0000-0000-0000-000000000002';
select is( pg_temp.told(), 'room 2 x1', 'the room gets another name' );

insert into public.recipes (id, user_id, title) values ('f5000000-0000-0000-0000-000000000002', 'a5000000-0000-0000-0000-000000000001', 'Soup');
select is( pg_temp.told(), 'nothing', 'no page waits for one''s own recipes' );
insert into public.shopping_list_items (id, user_id, name) values ('e5000000-0000-0000-0000-000000000002', 'a5000000-0000-0000-0000-000000000001', 'salt');
select is( pg_temp.told(), 'owner''s plan x1', 'one''s own list has a channel, that of one''s plan' );
update public.shopping_list_items set checked = true where id = 'e5000000-0000-0000-0000-000000000002';
select is( pg_temp.told(), 'owner''s plan x1', 'for what''s ticked' );
delete from public.shopping_list_items where id = 'e5000000-0000-0000-0000-000000000002';
select is( pg_temp.told(), 'owner''s plan x1', 'and taken off too' );
insert into public.meal_plan_entries (user_id, recipe_id, plan_date, meal_slot, servings)
  values ('a5000000-0000-0000-0000-000000000001', 'f5000000-0000-0000-0000-000000000002', '2026-12-28', 'lunch', 2);
select is( pg_temp.told(), 'owner''s plan x1', 'and one''s own plan has it' );

select is(
  (select count(*) from realtime.messages m join already using (id)
   where m.event <> 'changed' or not m.private or m.payload - 'id' <> '{}'),
  0::bigint, 'none of it says what has changed, or goes over a channel open to all'
);

-- The rows themselves used to go out: for the ones deleted, to every account.
select is_empty( $$ select tablename from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' $$, 'no rows go out' );
select is_empty( $$ select relname from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r' and relreplident <> 'd' $$, 'nor are their old values kept for it' );

-- ============ who may listen ============
-- As Realtime asks when someone joins a channel: what the policy lets them see
-- with that channel as realtime.topic().
create function pg_temp.may_hear(who text, channel text) returns boolean language plpgsql as $$
declare
  hears boolean;
begin
  perform set_config('realtime.topic', channel, true);
  perform set_config('request.jwt.claims', case when who is null then '{"role":"anon"}' else json_build_object('sub', who, 'role', 'authenticated')::text end, true);
  execute format('set local role %I', case when who is null then 'anon' else 'authenticated' end);
  select exists (select 1 from realtime.messages) into hears;
  reset role;
  return hears;
end $$;

select ok( pg_temp.may_hear('a5000000-0000-0000-0000-000000000001', 'room:d5000000-0000-0000-0000-000000000001'), 'the owner hears of the room' );
select ok( pg_temp.may_hear('b5000000-0000-0000-0000-000000000002', 'room:d5000000-0000-0000-0000-000000000001'), 'so does a member' );
select ok( not pg_temp.may_hear('b5000000-0000-0000-0000-000000000002', 'room:d5000000-0000-0000-0000-000000000002'), 'who doesn''t of a room they aren''t in' );
select ok( not pg_temp.may_hear('c5000000-0000-0000-0000-000000000003', 'room:d5000000-0000-0000-0000-000000000001'), 'nor does an outsider of any' );
select ok( not pg_temp.may_hear('c5000000-0000-0000-0000-000000000003', 'room:d5000000-0000-0000-0000-000000000002'), 'invited or not, until they''ve joined' );
select ok( not pg_temp.may_hear(null, 'room:d5000000-0000-0000-0000-000000000001'), 'nor a visitor' );
select ok( pg_temp.may_hear('a5000000-0000-0000-0000-000000000001', 'plan:a5000000-0000-0000-0000-000000000001'), 'one hears of one''s own plan' );
select ok( not pg_temp.may_hear('b5000000-0000-0000-0000-000000000002', 'plan:a5000000-0000-0000-0000-000000000001'), 'and no one else, though they share a room' );
select ok( not pg_temp.may_hear(null, 'plan:'), 'a visitor has no plan' );
select ok( not pg_temp.may_hear('c5000000-0000-0000-0000-000000000003', 'room:nonsense'), 'a channel that can''t be is just refused' );
delete from public.room_members where user_id = 'b5000000-0000-0000-0000-000000000002';
select ok( not pg_temp.may_hear('b5000000-0000-0000-0000-000000000002', 'room:d5000000-0000-0000-0000-000000000001'), 'nor does someone who''s been taken out of the room' );

-- ============ and speak ============
select set_config('realtime.topic', 'room:d5000000-0000-0000-0000-000000000001', true);
set local role authenticated;
set local "request.jwt.claims" to '{"sub":"a5000000-0000-0000-0000-000000000001","role":"authenticated"}';
select throws_ok(
  $$ insert into realtime.messages (topic, extension, event, payload, private)
     values ('room:d5000000-0000-0000-0000-000000000001', 'broadcast', 'changed', '{}', true) $$,
  '42501', null, 'only the database speaks on them, not even the owner'
);
reset role;

-- ============ and what's gone with everything in it ============
select pg_temp.told();
delete from public.rooms where id = 'd5000000-0000-0000-0000-000000000002';
select matches( pg_temp.told(), '^room 2 x', 'a room that goes, goes for the pages open on it too' );
select lives_ok( $$ delete from auth.users where id = 'a5000000-0000-0000-0000-000000000001' $$, 'someone can still delete their account' );

select * from finish();
rollback;
