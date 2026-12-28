-- supabase/tests/room_pantry.test.sql
-- pgTAP: what a room's members have at home is shared by them, and by no one
-- else; finishing a room's shop files the food there.
--
-- Run with:  supabase test db
-- (see rooms_rls.test.sql for how a user is simulated)
begin;
select plan(31);

--   A  owner of the room     B  a member of it     C  not in it
insert into auth.users (
  instance_id, id, aud, role, email, encrypted_password,
  email_confirmed_at, created_at, updated_at,
  raw_app_meta_data, raw_user_meta_data,
  confirmation_token, email_change, email_change_token_new, recovery_token
)
select '00000000-0000-0000-0000-000000000000', id::uuid, 'authenticated', 'authenticated', email, '',
  now(), now(), now(), '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb, '', '', '', ''
from (values
  ('a7000000-0000-0000-0000-000000000001', 'home-a@test.com'),
  ('b7000000-0000-0000-0000-000000000002', 'home-b@test.com'),
  ('c7000000-0000-0000-0000-000000000003', 'home-c@test.com')) as u(id, email);
insert into public.rooms (id, name, owner_id) values
  ('d7000000-0000-0000-0000-000000000001', 'Home', 'a7000000-0000-0000-0000-000000000001'),
  ('d7000000-0000-0000-0000-000000000002', 'A''s other room', 'a7000000-0000-0000-0000-000000000001'),
  ('d7000000-0000-0000-0000-000000000003', 'C''s room', 'c7000000-0000-0000-0000-000000000003');
insert into public.room_members (room_id, user_id) values ('d7000000-0000-0000-0000-000000000001', 'b7000000-0000-0000-0000-000000000002');

-- ============ shared by its members ============
set local role authenticated;
set local "request.jwt.claims" to '{"sub":"a7000000-0000-0000-0000-000000000001","email":"home-a@test.com"}';
select lives_ok( $$ insert into public.room_pantry_items (room_id, name, amount) values
  ('d7000000-0000-0000-0000-000000000001', '鸡蛋', '10 个'), ('d7000000-0000-0000-0000-000000000001', 'rice', null) $$, 'the owner says what there is' );
set local "request.jwt.claims" to '{"sub":"b7000000-0000-0000-0000-000000000002","email":"home-b@test.com"}';
select results_eq( $$ select name, amount from public.room_pantry_items order by name $$, $$ values ('rice', null), ('鸡蛋', '10 个') $$, 'a member sees it' );
select lives_ok( $$ insert into public.room_pantry_items (room_id, name) values ('d7000000-0000-0000-0000-000000000001', 'milk') $$, 'adds to it' );
select lives_ok( $$ update public.room_pantry_items set amount = '2 个' where name = '鸡蛋' $$, 'notes how much is left' );
select lives_ok( $$ delete from public.room_pantry_items where name = 'rice' $$, 'and takes off what''s used up' );
set local "request.jwt.claims" to '{"sub":"a7000000-0000-0000-0000-000000000001","email":"home-a@test.com"}';
select results_eq( $$ select name, amount from public.room_pantry_items order by name $$, $$ values ('milk', null), ('鸡蛋', '2 个') $$, 'which the owner sees' );
select throws_ok( $$ insert into public.room_pantry_items (room_id, name) values ('d7000000-0000-0000-0000-000000000001', 'milk') $$, '23505', null, 'each thing is there once' );
select is_empty( $$ select name from public.pantry_items $$, 'one''s own is apart from it' );

-- ============ and by no one else ============
set local "request.jwt.claims" to '{"sub":"c7000000-0000-0000-0000-000000000003","email":"home-c@test.com"}';
select is_empty( $$ select name from public.room_pantry_items $$, 'someone else doesn''t see it' );
select throws_ok( $$ insert into public.room_pantry_items (room_id, name) values ('d7000000-0000-0000-0000-000000000001', 'sand') $$, '42501', null, 'nor adds to it' );
update public.room_pantry_items set amount = 'none' where room_id = 'd7000000-0000-0000-0000-000000000001';
delete from public.room_pantry_items where room_id = 'd7000000-0000-0000-0000-000000000001';
insert into public.room_pantry_items (room_id, name) values ('d7000000-0000-0000-0000-000000000003', 'salt');
select throws_ok( $$ update public.room_pantry_items set room_id = 'd7000000-0000-0000-0000-000000000001' $$, '42501', null, 'not even by moving their own there' );
set local "request.jwt.claims" to '{"sub":"b7000000-0000-0000-0000-000000000002","email":"home-b@test.com"}';
select results_eq( $$ select name, amount from public.room_pantry_items order by name $$, $$ values ('milk', null), ('鸡蛋', '2 个') $$, 'and it''s all as it was' );
reset role;
set local role anon;
set local "request.jwt.claims" to '{"role":"anon"}';
select throws_ok( $$ select name from public.room_pantry_items $$, '42501', null, 'a visitor is refused' );
reset role;

-- ============ finishing a shop ============
insert into public.shopping_list_items (id, user_id, room_id, name, checked) values
  ('e7000000-0000-0000-0000-000000000001', 'a7000000-0000-0000-0000-000000000001', 'd7000000-0000-0000-0000-000000000001', 'eggs', true),
  ('e7000000-0000-0000-0000-000000000002', 'a7000000-0000-0000-0000-000000000001', 'd7000000-0000-0000-0000-000000000001', 'milk', true),
  ('e7000000-0000-0000-0000-000000000003', 'b7000000-0000-0000-0000-000000000002', null, 'tea', true),
  ('e7000000-0000-0000-0000-000000000004', 'b7000000-0000-0000-0000-000000000002', null, 'jam', true);
update public.room_pantry_items set amount = 'half a bottle' where name = 'milk';
set local role authenticated;
set local "request.jwt.claims" to '{"sub":"c7000000-0000-0000-0000-000000000003","email":"home-c@test.com"}';
select throws_ok( $$ select public.complete_shopping(array['e7000000-0000-0000-0000-000000000001'::uuid], array['eggs'], 'd7000000-0000-0000-0000-000000000001') $$,
  '42501', null, 'someone else can''t finish a room''s shop' );
set local "request.jwt.claims" to '{"sub":"b7000000-0000-0000-0000-000000000002","email":"home-b@test.com"}';
select is( (select count(*) from public.shopping_list_items where room_id is not null), 2::bigint, 'and nothing has come off its list' );
select is(
  public.complete_shopping(array['e7000000-0000-0000-0000-000000000001', 'e7000000-0000-0000-0000-000000000002']::uuid[],
    array['eggs', 'milk', 'eggs', ''], 'd7000000-0000-0000-0000-000000000001'),
  2, 'a member can' );
select results_eq( $$ select name, amount from public.room_pantry_items order by name $$,
  $$ values ('eggs', null), ('milk', 'half a bottle'), ('鸡蛋', '2 个') $$, 'the food is with the room''s, each once, with what was noted' );
select is_empty( $$ select name from public.pantry_items $$, 'and not with their own' );
select is( public.complete_shopping(array['e7000000-0000-0000-0000-000000000003'::uuid], array['tea']), 1, 'without a room, as the site called it before' );
select is( public.complete_shopping(array['e7000000-0000-0000-0000-000000000004'::uuid], array['jam'], null), 1, 'or as it says so now' );
select results_eq( $$ select name from public.pantry_items order by name $$, $$ values ('jam'), ('tea') $$, 'it''s one''s own' );
reset role;
select is( (select prosecdef from pg_proc where oid = 'public.complete_shopping(uuid[], text[], uuid)'::regprocedure), false, 'it runs as its caller' );
select ok( not has_function_privilege('anon', 'public.complete_shopping(uuid[], text[], uuid)', 'execute'), 'a visitor can''t call it' );
select is( (select count(*) from pg_proc where proname = 'complete_shopping'), 1::bigint, 'and there''s one of it, so a call is never in doubt' );

-- ============ open pages hear of it ============
create temp table before_that as select id from realtime.messages;
grant all on before_that to public;
create function pg_temp.told() returns bigint language sql as $$
  with new_ones as (
    select id from realtime.messages where topic = 'room:d7000000-0000-0000-0000-000000000001' and id not in (select id from before_that)
  ), noted as (insert into before_that select id from new_ones)
  select count(*) from new_ones
$$;
insert into public.room_pantry_items (room_id, name) select 'd7000000-0000-0000-0000-000000000001', 'thing ' || n from generate_series(1, 9) n;
select is( pg_temp.told(), 1::bigint, 'nine at once are one change' );
update public.room_pantry_items set amount = 'lots' where name = 'eggs';
select is( pg_temp.told(), 1::bigint, 'so is an amount' );
delete from public.room_pantry_items where name like 'thing %';
select is( pg_temp.told(), 1::bigint, 'and taking things off' );
delete from public.room_pantry_items where name like 'thing %';
select is( pg_temp.told(), 0::bigint, 'which are gone then' );

-- ============ who leaves, and what goes with the room ============
delete from public.room_members where user_id = 'b7000000-0000-0000-0000-000000000002';
set local role authenticated;
set local "request.jwt.claims" to '{"sub":"b7000000-0000-0000-0000-000000000002","email":"home-b@test.com"}';
select is_empty( $$ select name from public.room_pantry_items $$, 'whoever has left doesn''t see it any more' );
reset role;
select is( (select count(*) from public.room_pantry_items where room_id = 'd7000000-0000-0000-0000-000000000001'), 3::bigint, 'but what they put there stays' );
delete from public.rooms where id = 'd7000000-0000-0000-0000-000000000001';
select is_empty( $$ select name from public.room_pantry_items where room_id = 'd7000000-0000-0000-0000-000000000001' $$, 'it goes with the room' );

select * from finish();
rollback;
