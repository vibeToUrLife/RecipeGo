-- supabase/tests/find_recipes.test.sql
-- pgTAP: favourites are each person's own, on recipes they can see; a recipe's
-- kind is one of those there are, and is saved with it.
--
-- Run with:  supabase test db
-- (see rooms_rls.test.sql for how a user is simulated)
begin;
select plan(28);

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
  ('a8000000-0000-0000-0000-000000000001', 'find-a@test.com'),
  ('b8000000-0000-0000-0000-000000000002', 'find-b@test.com'),
  ('c8000000-0000-0000-0000-000000000003', 'find-c@test.com')) as u(id, email);
insert into public.rooms (id, name, owner_id) values
  ('d8000000-0000-0000-0000-000000000001', 'Home', 'a8000000-0000-0000-0000-000000000001');
insert into public.room_members (room_id, user_id) values ('d8000000-0000-0000-0000-000000000001', 'b8000000-0000-0000-0000-000000000002');
insert into public.recipes (id, title, user_id, room_id) values
  ('e8000000-0000-0000-0000-000000000001', 'A''s own', 'a8000000-0000-0000-0000-000000000001', null),
  ('e8000000-0000-0000-0000-000000000002', 'The room''s', 'a8000000-0000-0000-0000-000000000001', 'd8000000-0000-0000-0000-000000000001'),
  ('e8000000-0000-0000-0000-000000000003', 'C''s own', 'c8000000-0000-0000-0000-000000000003', null);

-- ============ favourites ============
set local role authenticated;
set local "request.jwt.claims" to '{"sub":"a8000000-0000-0000-0000-000000000001","email":"find-a@test.com"}';
select lives_ok( $$ insert into public.recipe_favourites (recipe_id) values
  ('e8000000-0000-0000-0000-000000000001'), ('e8000000-0000-0000-0000-000000000002') $$, 'you mark a recipe of your own, and one of a room' );
select throws_ok( $$ insert into public.recipe_favourites (recipe_id) values ('e8000000-0000-0000-0000-000000000001') $$, '23505', null, 'each once' );
select lives_ok( $$ insert into public.recipe_favourites (recipe_id) values ('e8000000-0000-0000-0000-000000000001') on conflict do nothing $$, 'which the app takes as done' );
select throws_ok( $$ insert into public.recipe_favourites (recipe_id) values ('e8000000-0000-0000-0000-000000000003') $$, '42501', null, 'but not one of someone else''s' );
select throws_ok( $$ insert into public.recipe_favourites (user_id, recipe_id) values ('b8000000-0000-0000-0000-000000000002', 'e8000000-0000-0000-0000-000000000002') $$, '42501', null, 'nor for someone else' );

set local "request.jwt.claims" to '{"sub":"b8000000-0000-0000-0000-000000000002","email":"find-b@test.com"}';
select is_empty( $$ select recipe_id from public.recipe_favourites $$, 'others in the room don''t see what you marked' );
select lives_ok( $$ insert into public.recipe_favourites (recipe_id) values ('e8000000-0000-0000-0000-000000000002') $$, 'and mark their own' );
select throws_ok( $$ update public.recipe_favourites set recipe_id = 'e8000000-0000-0000-0000-000000000001' $$, '42501', null, 'a mark can''t be moved to another recipe' );
delete from public.recipe_favourites;
select is_empty( $$ select recipe_id from public.recipe_favourites $$, 'a mark can be taken off' );
set local "request.jwt.claims" to '{"sub":"a8000000-0000-0000-0000-000000000001","email":"find-a@test.com"}';
select results_eq( $$ select recipe_id from public.recipe_favourites order by recipe_id $$,
  $$ values ('e8000000-0000-0000-0000-000000000001'::uuid), ('e8000000-0000-0000-0000-000000000002'::uuid) $$, 'taking off all yours leaves other people''s' );

set local "request.jwt.claims" to '{"sub":"c8000000-0000-0000-0000-000000000003","email":"find-c@test.com"}';
select is_empty( $$ select recipe_id from public.recipe_favourites $$, 'someone outside sees none' );
select throws_ok( $$ insert into public.recipe_favourites (recipe_id) values ('e8000000-0000-0000-0000-000000000002') $$, '42501', null, 'and can''t mark a room''s recipe' );
reset role;
set local role anon;
set local "request.jwt.claims" to '{"role":"anon"}';
select throws_ok( $$ select recipe_id from public.recipe_favourites $$, '42501', null, 'a visitor is refused' );
reset role;

-- Marks go with the recipe, and with the person.
set local role authenticated;
set local "request.jwt.claims" to '{"sub":"b8000000-0000-0000-0000-000000000002","email":"find-b@test.com"}';
insert into public.recipe_favourites (recipe_id) values ('e8000000-0000-0000-0000-000000000002');
select lives_ok( $$ delete from public.recipes where id = 'e8000000-0000-0000-0000-000000000002' $$, 'a recipe people have marked can be deleted' );
reset role;
select results_eq( $$ select user_id, recipe_id from public.recipe_favourites where user_id in ('a8000000-0000-0000-0000-000000000001', 'b8000000-0000-0000-0000-000000000002') $$,
  $$ values ('a8000000-0000-0000-0000-000000000001'::uuid, 'e8000000-0000-0000-0000-000000000001'::uuid) $$, 'and everyone''s marks go with it' );
insert into public.recipe_favourites (user_id, recipe_id) values ('c8000000-0000-0000-0000-000000000003', 'e8000000-0000-0000-0000-000000000003');
select lives_ok( $$ delete from auth.users where id = 'c8000000-0000-0000-0000-000000000003' $$, 'someone who has marked recipes can be deleted' );
select is_empty( $$ select 1 from public.recipe_favourites where user_id = 'c8000000-0000-0000-0000-000000000003' $$, 'and so are their marks' );

-- ============ the kind of dish ============
set local role authenticated;
set local "request.jwt.claims" to '{"sub":"a8000000-0000-0000-0000-000000000001","email":"find-a@test.com"}';
select is( (select category from public.recipes where id = 'e8000000-0000-0000-0000-000000000001'), null, 'a recipe has none till one is picked' );
select throws_ok( $$ update public.recipes set category = 'breakfast' where id = 'e8000000-0000-0000-0000-000000000001' $$, '23514', null, 'and only one of those there are' );

create temp table saved as select public.save_recipe(null, '{"title":"Tom yum","servings":2,"category":"soup"}', '[{"name":"prawns","position":0}]', '[]') as answer;
select is( (select answer ->> 'status' from saved), 'saved', 'a new recipe is saved with one' );
select is( (select category from public.recipes where title = 'Tom yum'), 'soup', 'which it then has' );
select is( public.save_recipe((select (answer ->> 'id')::uuid from saved), '{"title":"Tom yum","servings":4}', '[]', '[]') ->> 'status', 'saved', 'the site as it was, which sends none, still saves' );
select results_eq( $$ select servings, category from public.recipes where title = 'Tom yum' $$, $$ values (4, 'soup') $$, 'and leaves it as it is' );
select is( public.save_recipe((select (answer ->> 'id')::uuid from saved), '{"title":"Tom yum","servings":4,"category":"staple"}', '[]', '[]') ->> 'status', 'saved', 'another can be picked' );
select is( (select category from public.recipes where title = 'Tom yum'), 'staple', 'which it then has instead' );
select is( public.save_recipe((select (answer ->> 'id')::uuid from saved), '{"title":"Tom yum","servings":4,"category":null}', '[]', '[]') ->> 'status', 'saved', 'or none' );
select is( (select category from public.recipes where title = 'Tom yum'), null, 'to be told from the recipe again' );
select throws_ok( $$ select public.save_recipe(null, '{"title":"Toast","servings":1,"category":"breakfast"}', '[]', '[]') $$, '23514', null, 'and one there isn''t is refused' );
reset role;

select * from finish();
rollback;
