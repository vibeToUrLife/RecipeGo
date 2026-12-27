-- supabase/tests/small_limits.test.sql
-- pgTAP: the limits 20261227155000_small_limits.sql adds.
--
-- Run with:  supabase test db
-- (see rooms_rls.test.sql for how a user is simulated)
begin;
select plan(37);

--   A  owner of the room     B  a member of it     C  invited to it
insert into auth.users (
  instance_id, id, aud, role, email, encrypted_password,
  email_confirmed_at, created_at, updated_at,
  raw_app_meta_data, raw_user_meta_data,
  confirmation_token, email_change, email_change_token_new, recovery_token
)
select '00000000-0000-0000-0000-000000000000', id::uuid, 'authenticated', 'authenticated', email, '',
  now(), now(), now(), '{"provider":"email","providers":["email"]}'::jsonb, meta, '', '', '', ''
from (values
  ('a5000000-0000-0000-0000-000000000001', 'limit-a@test.com', '{}'::jsonb),
  ('b5000000-0000-0000-0000-000000000002', 'limit-b@test.com', '{}'::jsonb),
  ('c5000000-0000-0000-0000-000000000003', 'limit-c@test.com',
    jsonb_build_object('full_name', repeat('厨', 5000), 'avatar_url', 'https://' || repeat('a', 5000)))) as u(id, email, meta);
insert into public.rooms (id, name, owner_id) values ('d5000000-0000-0000-0000-000000000004', 'Family', 'a5000000-0000-0000-0000-000000000001');
insert into public.room_members (room_id, user_id) values ('d5000000-0000-0000-0000-000000000004', 'b5000000-0000-0000-0000-000000000002');
insert into public.room_invites (room_id, email, invited_by)
values ('d5000000-0000-0000-0000-000000000004', 'limit-c@test.com', 'a5000000-0000-0000-0000-000000000001');
insert into public.recipes (id, user_id, title, room_id) values
  ('f5000000-0000-0000-0000-000000000006', 'a5000000-0000-0000-0000-000000000001', 'A''s own', null),
  ('f5000000-0000-0000-0000-000000000007', 'b5000000-0000-0000-0000-000000000002', 'B''s own', null),
  ('f5000000-0000-0000-0000-000000000008', 'a5000000-0000-0000-0000-000000000001', 'The family''s', 'd5000000-0000-0000-0000-000000000004');

select is( (select char_length(display_name) from public.profiles where id = 'c5000000-0000-0000-0000-000000000003'),
  200, 'someone with a name without end can sign up, and it''s cut' );

-- ============ who sees an invite ============
set local role authenticated;
set local "request.jwt.claims" to '{"sub":"a5000000-0000-0000-0000-000000000001","email":"limit-a@test.com"}';
select results_eq( $$ select email from public.room_invites $$, $$ values ('limit-c@test.com') $$, 'the owner sees whom they invited' );
set local "request.jwt.claims" to '{"sub":"c5000000-0000-0000-0000-000000000003","email":"limit-c@test.com"}';
select results_eq( $$ select email from public.room_invites $$, $$ values ('limit-c@test.com') $$, 'whoever was invited sees that they were' );
set local "request.jwt.claims" to '{"sub":"b5000000-0000-0000-0000-000000000002","email":"limit-b@test.com"}';
select is_empty( $$ select email from public.room_invites $$, 'the other members don''t see their address' );

-- ============ planning a meal (as B) ============
select lives_ok( $$ insert into public.meal_plan_entries (recipe_id, plan_date, meal_slot, servings)
  values ('f5000000-0000-0000-0000-000000000007', '2027-01-04', 'dinner', 2) $$, 'one''s own recipe can be planned' );
select lives_ok( $$ insert into public.meal_plan_entries (recipe_id, plan_date, meal_slot, servings, room_id)
  values ('f5000000-0000-0000-0000-000000000008', '2027-01-04', 'dinner', 2, 'd5000000-0000-0000-0000-000000000004') $$, 'and one of the room''s' );
select throws_ok( $$ insert into public.meal_plan_entries (recipe_id, plan_date, meal_slot, servings, room_id)
  values ('f5000000-0000-0000-0000-000000000006', '2027-01-04', 'dinner', 2, 'd5000000-0000-0000-0000-000000000004') $$,
  '42501', null, 'but not one only somebody else can see' );

-- ============ what's no use to anyone ============
select throws_ok( $$ select 1 from public.tags $$, '42501', null, 'the tables for tags are closed' );
select throws_ok( $$ insert into public.recipe_tags values ('f5000000-0000-0000-0000-000000000007', gen_random_uuid()) $$, '42501', null, 'both of them' );

-- ============ how long a text can be (as B) ============
select throws_ok( format('update public.%I set %I = repeat(''x'', %s) where %s', t, c, n, w), '23514', null, format('%s.%s has an end', t, c) )
from (values
  ('profiles', 'display_name', 201, 'id = (select auth.uid())'),
  ('recipes', 'title', 1001, 'id = ''f5000000-0000-0000-0000-000000000008'''),
  ('recipes', 'description', 20001, 'id = ''f5000000-0000-0000-0000-000000000008'''),
  ('meal_plan_entries', 'note', 2001, 'true')) as v(t, c, n, w);
select throws_ok( $$ insert into public.steps (recipe_id, step_number, text) values ('f5000000-0000-0000-0000-000000000007', 1, repeat('x', 20001)) $$, '23514', null, 'a step has an end' );
select throws_ok( $$ insert into public.ingredients (recipe_id, name) values ('f5000000-0000-0000-0000-000000000007', repeat('x', 2001)) $$, '23514', null, 'and an ingredient' );
select throws_ok( $$ insert into public.shopping_list_items (name) values (repeat('x', 2001)) $$, '23514', null, 'and an item to buy' );
select throws_ok( $$ insert into public.pantry_items (name) values (repeat('x', 2001)) $$, '23514', null, 'and one at home' );
select lives_ok( $$ insert into public.steps (recipe_id, step_number, text) values ('f5000000-0000-0000-0000-000000000007', 1, repeat('煮', 20000)) $$, 'up to there, any alphabet will do' );
select throws_ok( format('insert into public.shopping_list_items (name, total_quantity) values (''Milk'', %L)', q), '23514', null, q || ' isn''t an amount to buy' )
from (values ('Infinity'), ('-Infinity'), ('NaN'), ('1e300')) as v(q);
select throws_ok( $$ insert into public.ingredients (recipe_id, name, quantity) values ('f5000000-0000-0000-0000-000000000007', 'Milk', 'Infinity') $$, '23514', null, 'nor one to cook with' );
select lives_ok( $$ insert into public.shopping_list_items (name, total_quantity) values ('Milk', null), ('Milk', 0.5), ('Milk', 100000000) $$, 'any real one is' );
select throws_ok( $$ insert into public.shopping_list_items (name, source_recipe_ids) select 'Milk', array_agg(gen_random_uuid()) from generate_series(1, 1001) $$,
  '23514', null, 'an item can''t be for a thousand recipes' );
reset role;
select is_empty(
  $$ select c.relname || '.' || a.attname
     from pg_class c join pg_attribute a on a.attrelid = c.oid
     where c.relnamespace = 'public'::regnamespace and c.relkind = 'r' and a.atttypid = 'text'::regtype and a.attnum > 0 and not a.attisdropped
       and has_table_privilege('authenticated', c.oid, 'insert, update')
       and exists (select from pg_policy p where p.polrelid = c.oid and p.polcmd in ('a', 'w', '*'))
       and not exists (select from pg_constraint k where k.conrelid = c.oid and k.contype = 'c' and a.attnum = any(k.conkey)) $$,
  'no text anyone can write is without a limit'
);

-- ============ imports a minute ============
set local role authenticated;
set local "request.jwt.claims" to '{"sub":"b5000000-0000-0000-0000-000000000002","email":"limit-b@test.com"}';
select results_eq( $$ select public.take_import_turn() from generate_series(1, 10) $$, $$ select 0 from generate_series(1, 10) $$, 'ten imports go right ahead' );
select ok( public.take_import_turn() between 1 and 60, 'the next is told how long to wait' );
set local "request.jwt.claims" to '{"sub":"a5000000-0000-0000-0000-000000000001","email":"limit-a@test.com"}';
select is( public.take_import_turn(), 0, 'someone else has ten of their own' );
select throws_ok( $$ select 1 from public.import_turns $$, '42501', null, 'the count isn''t theirs to see' );
select throws_ok( $$ delete from public.import_turns $$, '42501', null, 'nor to start over' );
reset role;
update public.import_turns set since = since - interval '61 seconds';
set local role authenticated;
set local "request.jwt.claims" to '{"sub":"b5000000-0000-0000-0000-000000000002","email":"limit-b@test.com"}';
select results_eq( $$ select public.take_import_turn() from generate_series(1, 10) $$, $$ select 0 from generate_series(1, 10) $$, 'a minute later there are ten more' );
set local "request.jwt.claims" to '{}';
select throws_ok( $$ select public.take_import_turn() $$, '23502', null, 'nobody at all has none' );
reset role;

-- ============ phones a person (saved by the server) ============
set local role service_role;
insert into public.push_subscriptions (endpoint, user_id, p256dh, auth, created_at)
select 'https://fcm.googleapis.com/' || n, 'b5000000-0000-0000-0000-000000000002', '', '', now() - n * interval '1 day' from generate_series(1, 20) n;
insert into public.push_subscriptions (endpoint, user_id, p256dh, auth)
values ('https://fcm.googleapis.com/a', 'a5000000-0000-0000-0000-000000000001', '', '');
select is( (select count(*) from public.push_subscriptions), 21::bigint, 'twenty phones each are kept' );
insert into public.push_subscriptions (endpoint, user_id, p256dh, auth, created_at)
values ('https://fcm.googleapis.com/new', 'b5000000-0000-0000-0000-000000000002', '', '', now() - interval '1 year');
select is_empty( $$ select 1 from public.push_subscriptions where endpoint = 'https://fcm.googleapis.com/20' $$, 'the oldest makes way for the next' );
select isnt_empty( $$ select 1 from public.push_subscriptions where endpoint = 'https://fcm.googleapis.com/new' $$, 'which stays, whatever its age' );
insert into public.push_subscriptions (endpoint, user_id, p256dh, auth)
values ('https://fcm.googleapis.com/a', 'b5000000-0000-0000-0000-000000000002', '', '')
on conflict (endpoint) do update set user_id = excluded.user_id;
select results_eq( $$ select user_id, count(*) from public.push_subscriptions group by user_id $$,
  $$ values ('b5000000-0000-0000-0000-000000000002'::uuid, 20::bigint) $$, 'and one handed over counts as theirs' );
reset role;

select * from finish();
rollback;
