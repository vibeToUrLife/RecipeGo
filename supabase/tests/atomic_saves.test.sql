-- supabase/tests/atomic_saves.test.sql
-- pgTAP: saving a recipe, adding to a shopping list and finishing a shop each
-- happen whole or not at all, and only to what's yours to change.
--
-- Run with:  supabase test db
-- (see rooms_rls.test.sql for how a user is simulated)
begin;
select plan(36);

insert into auth.users (
  instance_id, id, aud, role, email, encrypted_password,
  email_confirmed_at, created_at, updated_at,
  raw_app_meta_data, raw_user_meta_data,
  confirmation_token, email_change, email_change_token_new, recovery_token
)
select '00000000-0000-0000-0000-000000000000', id::uuid, 'authenticated', 'authenticated', email, '',
  now(), now(), now(), '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb, '', '', '', ''
from (values
  ('a3000000-0000-0000-0000-000000000001', 'save-a@test.com'),
  ('b3000000-0000-0000-0000-000000000002', 'save-b@test.com'),
  ('c3000000-0000-0000-0000-000000000003', 'save-x@test.com')) as u(id, email);
insert into public.rooms (id, name, owner_id)
values ('d3000000-0000-0000-0000-000000000004', 'Family', 'a3000000-0000-0000-0000-000000000001');
insert into public.room_members (room_id, user_id)
values ('d3000000-0000-0000-0000-000000000004', 'b3000000-0000-0000-0000-000000000002');

-- ============ save_recipe ============
set local role authenticated;
set local "request.jwt.claims" to '{"sub":"a3000000-0000-0000-0000-000000000001","email":"save-a@test.com"}';
select set_config('test.saved', public.save_recipe(
  null,
  '{"title":"Stew","description":"Slow","servings":4,"prep_minutes":10,"cook_minutes":null,"difficulty":"easy","source_url":null,"image_path":"p.jpg","room_id":"d3000000-0000-0000-0000-000000000004"}',
  '[{"name":"beef","quantity":0.5,"unit":"kg","category":"Meat & Seafood","position":0},{"name":"salt","quantity":null,"unit":null,"category":"Spices","position":1}]',
  '[{"step_number":1,"text":"Brown it","image_path":null},{"step_number":2,"text":"Wait","image_path":"s.jpg"}]')::text, true);
select is(current_setting('test.saved')::jsonb ->> 'status', 'saved', 'a new recipe is saved');
select set_config('test.id', current_setting('test.saved')::jsonb ->> 'id', true);
select results_eq(
  $$ select title, description, servings, prep_minutes, cook_minutes, difficulty, image_path from public.recipes where id = current_setting('test.id')::uuid $$,
  $$ values ('Stew', 'Slow', 4, 10, null::int, 'easy', 'p.jpg') $$, 'with what was given'
);
select results_eq(
  $$ select name, quantity, unit, category from public.ingredients where recipe_id = current_setting('test.id')::uuid order by position $$,
  $$ values ('beef', 0.5, 'kg', 'Meat & Seafood'), ('salt', null, null, 'Spices') $$, 'its ingredients'
);
select results_eq(
  $$ select text, image_path from public.steps where recipe_id = current_setting('test.id')::uuid order by step_number $$,
  $$ values ('Brown it', null), ('Wait', 's.jpg') $$, 'and its steps'
);
select throws_ok(
  $$ select public.save_recipe(null, '{"title":"Half","servings":1}', '[{"name":"x","position":0}]', '[{"step_number":1,"text":null}]') $$,
  '23502', null, 'one whose steps can''t be saved fails'
);
select is_empty( $$ select id from public.recipes where title = 'Half' $$, 'and leaves no half-saved recipe behind' );

-- B, a member, opens it and saves it.
set local "request.jwt.claims" to '{"sub":"b3000000-0000-0000-0000-000000000002","email":"save-b@test.com"}';
select set_config('test.seen', (select updated_at::text from public.recipes where id = current_setting('test.id')::uuid), true);
select is(public.save_recipe(
  current_setting('test.id')::uuid,
  '{"title":"Stew","servings":6,"room_id":"d3000000-0000-0000-0000-000000000004"}',
  '[{"name":"lamb","quantity":1,"unit":"kg","category":"Meat & Seafood","position":0}]',
  '[{"step_number":1,"text":"Roast it"}]', current_setting('test.seen')::timestamptz) ->> 'status', 'saved', 'another member can save it');
select results_eq(
  $$ select r.servings, r.image_path, r.user_id, (select string_agg(name, ',') from public.ingredients where recipe_id = r.id), (select string_agg(text, ',') from public.steps where recipe_id = r.id)
     from public.recipes r where id = current_setting('test.id')::uuid $$,
  $$ values (6, 'p.jpg', 'a3000000-0000-0000-0000-000000000001'::uuid, 'lamb', 'Roast it') $$,
  'which replaces its ingredients and steps, and keeps a photo it wasn''t told about, and who added it'
);

-- A had it open since before that.
set local "request.jwt.claims" to '{"sub":"a3000000-0000-0000-0000-000000000001","email":"save-a@test.com"}';
select set_config('test.late', public.save_recipe(
  current_setting('test.id')::uuid,
  '{"title":"Stew","servings":2,"image_path":null,"room_id":"d3000000-0000-0000-0000-000000000004"}',
  '[]', '[]', current_setting('test.seen')::timestamptz)::text, true);
select is(current_setting('test.late')::jsonb ->> 'status', 'changed', 'saving over what someone else saved since says so');
select is(
  (select count(*) from public.ingredients where recipe_id = current_setting('test.id')::uuid), 1::bigint, 'and changes nothing'
);
select is(public.save_recipe(
  current_setting('test.id')::uuid,
  '{"title":"Stew","servings":2,"image_path":null,"room_id":"d3000000-0000-0000-0000-000000000004"}',
  '[]', '[]', (current_setting('test.late')::jsonb ->> 'updated_at')::timestamptz) ->> 'status', 'saved',
  'until it''s asked to with the time that came back');
select results_eq(
  $$ select servings, image_path from public.recipes where id = current_setting('test.id')::uuid $$,
  $$ values (2, null::text) $$, 'a photo taken off is taken off'
);

set local "request.jwt.claims" to '{"sub":"c3000000-0000-0000-0000-000000000003","email":"save-x@test.com"}';
select is(
  public.save_recipe(current_setting('test.id')::uuid, '{"title":"Hacked","servings":1}', '[]', '[]') ->> 'status', 'gone',
  'someone outside the room can''t save it'
);
select throws_ok(
  $$ select public.save_recipe(null, '{"title":"Hi","servings":1,"room_id":"d3000000-0000-0000-0000-000000000004"}', '[]', '[]') $$,
  '42501', null, 'nor put one in the room'
);
set local "request.jwt.claims" to '{"sub":"b3000000-0000-0000-0000-000000000002","email":"save-b@test.com"}';
select is(
  public.save_recipe(current_setting('test.id')::uuid, '{"title":"Stew","servings":2,"room_id":null}', '[{"name":"beef","position":0}]', '[]') ->> 'status',
  'saved', 'a member can move it to their own recipes'
);
select results_eq(
  $$ select user_id, room_id from public.recipes where id = current_setting('test.id')::uuid $$,
  $$ values ('b3000000-0000-0000-0000-000000000002'::uuid, null::uuid) $$, 'which makes it theirs'
);

-- ============ add_to_shopping_list ============
insert into public.shopping_list_items (id, name, total_quantity, unit, checked, is_food, room_id) values
  ('e3000000-0000-0000-0000-000000000001', 'Beef', 500, 'g', false, true, 'd3000000-0000-0000-0000-000000000004'),
  ('e3000000-0000-0000-0000-000000000002', 'milk', 1, 'l', true, true, 'd3000000-0000-0000-0000-000000000004'),
  ('e3000000-0000-0000-0000-000000000003', 'eggs', null, null, false, true, 'd3000000-0000-0000-0000-000000000004'),
  ('e3000000-0000-0000-0000-000000000004', 'soap', 1, 'piece', false, false, 'd3000000-0000-0000-0000-000000000004'),
  ('e3000000-0000-0000-0000-000000000005', 'beef', 1, 'g', false, true, null);
select lives_ok(
  $$ select public.add_to_shopping_list('d3000000-0000-0000-0000-000000000004', '[
       {"name":" beef ","quantity":250.125,"unit":"g","category":"Meat & Seafood","is_food":true,"source_recipe_ids":["f3000000-0000-0000-0000-000000000001"]},
       {"name":"milk","quantity":2,"unit":"l","category":"Dairy & Eggs","is_food":true},
       {"name":"eggs","quantity":6,"unit":null,"category":"Dairy & Eggs","is_food":true},
       {"name":"soap","quantity":3,"unit":"piece","category":"Other","is_food":true},
       {"name":"beef","quantity":null,"unit":"g","category":"Meat & Seafood","is_food":true},
       {"name":"beef","quantity":2,"unit":"lb","category":"Meat & Seafood","is_food":true}]') $$,
  'adding a recipe''s ingredients to the room''s list'
);
select results_eq(
  $$ select total_quantity, name, source_recipe_ids from public.shopping_list_items where id = 'e3000000-0000-0000-0000-000000000001' $$,
  $$ values (750.13, 'Beef', '{f3000000-0000-0000-0000-000000000001}'::uuid[]) $$, 'adds to the row that''s there, in place'
);
select is(
  (select total_quantity from public.shopping_list_items where id = 'e3000000-0000-0000-0000-000000000003'), 6::numeric,
  'gives an amount to one that had none'
);
select results_eq(
  $$ select total_quantity, checked from public.shopping_list_items where name = 'milk' order by checked $$,
  $$ values (2::numeric, false), (1::numeric, true) $$, 'leaves alone one that''s ticked, bought already'
);
select results_eq(
  $$ select total_quantity, is_food from public.shopping_list_items where name = 'soap' order by is_food $$,
  $$ values (1::numeric, false), (3::numeric, true) $$, 'and one that isn''t food'
);
select results_eq(
  $$ select total_quantity from public.shopping_list_items where name = 'beef' and unit = 'lb' $$,
  $$ values (2::numeric) $$, 'another unit is a row of its own'
);
select is(
  (select total_quantity from public.shopping_list_items where id = 'e3000000-0000-0000-0000-000000000005'), 1::numeric,
  'my own list is left alone'
);
select lives_ok(
  $$ select public.add_to_shopping_list(null, '[{"name":"BEEF","quantity":4,"unit":"g","is_food":true},{"name":"rice","quantity":1,"unit":"kg","is_food":true}]') $$,
  'adding to my own list'
);
select results_eq(
  $$ select name, total_quantity, user_id from public.shopping_list_items where room_id is null order by name $$,
  $$ values ('beef', 5::numeric, 'b3000000-0000-0000-0000-000000000002'::uuid), ('rice', 1, 'b3000000-0000-0000-0000-000000000002') $$,
  'goes on it alone'
);
select public.add_to_shopping_list(null, '[
  {"id":"e3000000-0000-0000-0000-000000000006","name":"tea","quantity":1,"unit":null,"is_food":true},
  {"id":"e3000000-0000-0000-0000-000000000007","name":"rice","quantity":1,"unit":"kg","is_food":true}]');
select results_eq(
  $$ select name, total_quantity, id = 'e3000000-0000-0000-0000-000000000006' from public.shopping_list_items where room_id is null and name in ('tea', 'rice') order by name $$,
  $$ values ('rice', 2::numeric, false), ('tea', 1, true) $$, 'under the id it comes with, unless it''s added to one that''s there'
);
select throws_ok(
  $$ select public.add_to_shopping_list(null, '[{"id":"e3000000-0000-0000-0000-000000000001","name":"mine","quantity":1,"unit":null,"is_food":true}]') $$,
  '23505', null, 'which can''t be another item''s'
);
set local "request.jwt.claims" to '{"sub":"c3000000-0000-0000-0000-000000000003","email":"save-x@test.com"}';
select throws_ok(
  $$ select public.add_to_shopping_list('d3000000-0000-0000-0000-000000000004', '[{"name":"beef","quantity":1,"unit":"g","is_food":true}]') $$,
  '42501', null, 'someone outside the room can''t add to its list'
);

-- ============ complete_shopping ============
set local "request.jwt.claims" to '{"sub":"b3000000-0000-0000-0000-000000000002","email":"save-b@test.com"}';
insert into public.pantry_items (name, amount) values ('milk', 'half a bottle');
update public.shopping_list_items set checked = true where id = 'e3000000-0000-0000-0000-000000000001';
select is(
  public.complete_shopping(
    array(select id from public.shopping_list_items where name in ('milk', 'eggs')), array['milk', 'eggs', 'eggs', '']),
  1, 'takes off the ticked ones of those given (milk was, twice on the list; eggs wasn''t)'
);
select results_eq(
  $$ select name, amount from public.pantry_items order by name $$,
  $$ values ('eggs', null), ('milk', 'half a bottle') $$, 'files the food once, keeping how much is noted already'
);
select is(
  (select count(*) from public.shopping_list_items where id = 'e3000000-0000-0000-0000-000000000001'), 1::bigint,
  'one ticked that it wasn''t given stays'
);
select is(
  (select count(*) from public.shopping_list_items where name = 'milk'), 1::bigint, 'and one not ticked stays'
);
set local "request.jwt.claims" to '{"sub":"c3000000-0000-0000-0000-000000000003","email":"save-x@test.com"}';
select is(
  public.complete_shopping(array['e3000000-0000-0000-0000-000000000001'::uuid], '{}'), 0, 'someone outside the room takes nothing off'
);
reset role;

-- Every function here runs as its caller, so the access rules apply to it.
select is_empty(
  $$ select proname from pg_proc where pronamespace = 'public'::regnamespace
     and proname in ('save_recipe', 'add_to_shopping_list', 'complete_shopping') and prosecdef $$,
  'none of them runs past the access rules'
);
select ok(has_function_privilege('authenticated', 'public.save_recipe(uuid, jsonb, jsonb, jsonb, timestamptz)', 'execute'), 'someone signed in can save');
select ok(not has_function_privilege('anon', 'public.save_recipe(uuid, jsonb, jsonb, jsonb, timestamptz)', 'execute'), 'a visitor can''t');

select * from finish();
rollback;
