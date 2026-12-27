-- supabase/tests/unused_photos.test.sql
-- pgTAP: unused_photos() names the photos that may be taken out of storage for
-- good. Naming one that a recipe still shows would lose it, so most of this is
-- about what it leaves alone.
--
-- Run with:  supabase test db
-- (see rooms_rls.test.sql for how a user is simulated)
begin;
select plan(19);

insert into auth.users (
  instance_id, id, aud, role, email, encrypted_password,
  email_confirmed_at, created_at, updated_at,
  raw_app_meta_data, raw_user_meta_data,
  confirmation_token, email_change, email_change_token_new, recovery_token
)
select '00000000-0000-0000-0000-000000000000', id::uuid, 'authenticated', 'authenticated', email, '',
  now(), now(), now(), '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb, '', '', '', ''
from (values
  ('a4000000-0000-0000-0000-000000000001', 'photo-a@test.com'),
  ('b4000000-0000-0000-0000-000000000002', 'photo-b@test.com')) as u(id, email);

-- A photo of A's, named the way the app names them.
create function pg_temp.photo(n int) returns text language sql as
$$ select 'a4000000-0000-0000-0000-000000000001/00000000-0000-4000-8000-' || lpad(n::text, 12, '0') || '.jpg' $$;
-- What it says of the photos here, whatever else is lying in this database.
create function pg_temp.unused(variadic p_left int[] default '{}') returns setof text language sql as
$$ select u from public.unused_photos(array(select pg_temp.photo(n) from unnest(p_left) n)) u where u like 'a4000000%' $$;

insert into storage.buckets (id, name) values ('not-photos', 'not-photos');
insert into storage.objects (bucket_id, name, created_at)
select 'recipe-images', pg_temp.photo(n), now() from generate_series(1, 8) n;
insert into public.recipes (id, user_id, title, image_path) values
  ('e4000000-0000-0000-0000-000000000001', 'a4000000-0000-0000-0000-000000000001', 'Stew', pg_temp.photo(1)),
  ('e4000000-0000-0000-0000-000000000002', 'b4000000-0000-0000-0000-000000000002', 'Soup', pg_temp.photo(3)),
  ('e4000000-0000-0000-0000-000000000003', 'b4000000-0000-0000-0000-000000000002', 'Rice', '/' || pg_temp.photo(4));
insert into public.steps (recipe_id, step_number, text, image_path) values
  ('e4000000-0000-0000-0000-000000000001', 1, 'Chop', pg_temp.photo(2)),
  ('e4000000-0000-0000-0000-000000000001', 2, 'Fry', null);

-- ============ who may ask ============
set local role anon;
set local "request.jwt.claims" to '{}';
select throws_ok( $$ select public.unused_photos('{}') $$, '42501', null, 'a visitor can''t ask' );
reset role;
set local role authenticated;
set local "request.jwt.claims" to '{"sub":"a4000000-0000-0000-0000-000000000001","email":"photo-a@test.com"}';
select throws_ok( $$ select public.unused_photos('{}') $$, '42501', null, 'nor can someone signed in' );
reset role;
set local role service_role;
select lives_ok( $$ select public.unused_photos('{}') $$, 'the server can' );
reset role;

-- ============ photos of a recipe just deleted or changed ============
select is_empty( $$ select pg_temp.unused(1) $$, 'a photo its recipe shows stays' );
select is_empty( $$ select pg_temp.unused(2) $$, 'and one a step shows' );
select is_empty( $$ select pg_temp.unused(3) $$, 'and one only someone else''s recipe shows' );
select is_empty( $$ select pg_temp.unused(4) $$, 'and one whose place is written another way' );
select results_eq( $$ select pg_temp.unused(1, 5, 2) $$, $$ values (pg_temp.photo(5)) $$, 'one nothing shows may go' );
select is_empty( $$ select pg_temp.unused(99) $$, 'one that isn''t there any more isn''t named' );
delete from public.recipes where id = 'e4000000-0000-0000-0000-000000000001';
select set_eq(
  $$ select pg_temp.unused(1, 2) $$, $$ values (pg_temp.photo(1)), (pg_temp.photo(2)) $$,
  'once the recipe is deleted, its photo and its steps'' may go'
);

-- ============ photos nobody told of ============
select is_empty( $$ select pg_temp.unused() $$, 'a photo just uploaded is left for the recipe being written' );
update storage.objects set created_at = now() - interval '6 days' where name = pg_temp.photo(6);
select is_empty( $$ select pg_temp.unused() $$, 'and still is days later' );
update storage.objects set created_at = now() - interval '8 days' where name in (select pg_temp.photo(n) from generate_series(1, 6) n);
select set_eq(
  $$ select pg_temp.unused() $$, $$ select pg_temp.photo(n) from unnest(array[1, 2, 5, 6]) n $$,
  'after a week, whatever nothing shows may go, and nothing that''s shown'
);
select results_eq(
  $$ select pg_temp.unused(7) limit 1 $$, $$ values (pg_temp.photo(7)) $$, 'those just left behind come first'
);

insert into storage.objects (bucket_id, name, created_at) values
  ('recipe-images', 'a4000000-0000-0000-0000-000000000001/logo.jpg', now() - interval '1 year'),
  ('recipe-images', 'a4000000-0000-0000-0000-000000000001.jpg', now() - interval '1 year'),
  ('not-photos', pg_temp.photo(20), now() - interval '1 year');
select is_empty(
  $$ select u from pg_temp.unused() u where u like '%logo%' or u like '%01.jpg' and u not like '%/%' $$,
  'a file named by hand stays, however old'
);
select is_empty( $$ select u from pg_temp.unused(20) u where u = pg_temp.photo(20) $$, 'and so does anything outside the photos' );

insert into storage.objects (bucket_id, name, created_at)
select 'recipe-images', pg_temp.photo(n), now() - interval '1 year' from generate_series(1001, 1150) n;
select is( (select count(*) from public.unused_photos('{}')), 100::bigint, 'a hundred at a time' );
select results_eq(
  $$ select pg_temp.unused(8) limit 1 $$, $$ values (pg_temp.photo(8)) $$, 'with those just left behind among them'
);

-- ============ run by someone who can't see every recipe ============
-- Then it mustn't guess: every photo they can't see in use would look unused.
grant create on schema public to authenticated;
alter function public.unused_photos(text[]) owner to authenticated;
set local role service_role;
select throws_ok(
  $$ select public.unused_photos('{}') $$, 'P0001', null, 'it refuses rather than guess'
);
reset role;

select * from finish();
rollback;
