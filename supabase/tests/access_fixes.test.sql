-- supabase/tests/access_fixes.test.sql
-- pgTAP: the holes 20261227120000_access_fixes.sql closed stay closed.
--
-- Run with:  supabase test db
-- (see rooms_rls.test.sql for how a user is simulated)
begin;
select plan(36);

--   A  owner of the room     B  invited to it     X  a stranger with an account
insert into auth.users (
  instance_id, id, aud, role, email, encrypted_password,
  email_confirmed_at, created_at, updated_at,
  raw_app_meta_data, raw_user_meta_data,
  confirmation_token, email_change, email_change_token_new, recovery_token
)
select '00000000-0000-0000-0000-000000000000', id::uuid, 'authenticated', 'authenticated', email, '',
  now(), now(), now(), '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb, '', '', '', ''
from (values
  ('a2000000-0000-0000-0000-000000000001', 'fix-a@test.com'),
  ('b2000000-0000-0000-0000-000000000002', 'fix-b@test.com'),
  ('c2000000-0000-0000-0000-000000000003', 'fix-x@test.com')) as u(id, email);
insert into public.rooms (id, name, owner_id) values
  ('d2000000-0000-0000-0000-000000000004', 'Family', 'a2000000-0000-0000-0000-000000000001'),
  ('d2000000-0000-0000-0000-000000000005', 'Not yours', 'c2000000-0000-0000-0000-000000000003');
insert into public.recipes (id, user_id, title) values
  ('f2000000-0000-0000-0000-000000000006', 'a2000000-0000-0000-0000-000000000001', 'Secret sauce');

-- ============ a visitor without an account ============
select is_empty(
  $$ select c.relname, p from pg_class c, unnest(array['select','insert','update','delete','truncate']) p
     where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'v', 'm', 'p')
       and has_table_privilege('anon', c.oid, p) $$,
  'a visitor has no access to any table (a new one: see the default privileges in access_fixes)'
);
select is_empty(
  $$ select p.oid::regprocedure from pg_proc p
     where p.pronamespace = 'public'::regnamespace and has_function_privilege('anon', p.oid, 'execute') $$,
  'a visitor can call no function'
);
set local role anon;
select throws_ok(
  $$ select public.get_shareable_recipe('f2000000-0000-0000-0000-000000000006') $$,
  '42501', null, 'a visitor can''t read a recipe by its id'
);
reset role;
create table public.zz_made_later (id int);
create function public.zz_made_later() returns int language sql as 'select 1';
select ok(not has_table_privilege('anon', 'public.zz_made_later', 'select'), 'nor will they a table made later');
select ok(not has_function_privilege('anon', 'public.zz_made_later()', 'execute'), 'nor call a function made later');
select ok(has_function_privilege('authenticated', 'public.zz_made_later()', 'execute'), 'which someone signed in still can');

-- ============ a stranger ============
set local role authenticated;
set local "request.jwt.claims" to '{"sub":"c2000000-0000-0000-0000-000000000003","email":"fix-x@test.com"}';
select throws_ok(
  $$ insert into public.room_members (room_id, user_id)
     values ('d2000000-0000-0000-0000-000000000005', 'a2000000-0000-0000-0000-000000000001') $$,
  '42501', null, 'a room''s owner can''t put someone in it who never agreed'
);
select throws_ok(
  $$ update public.rooms set owner_id = 'a2000000-0000-0000-0000-000000000001'
     where id = 'd2000000-0000-0000-0000-000000000005' $$,
  '42501', null, 'nor make someone its owner'
);
select lives_ok(
  $$ update public.rooms set name = 'Mine' where id = 'd2000000-0000-0000-0000-000000000005' $$,
  'but can rename it'
);
select throws_ok(
  $$ update public.rooms set name = repeat('x', 101) where id = 'd2000000-0000-0000-0000-000000000005' $$,
  '23514', null, 'though not to something that fills the page of whoever they invite'
);
select lives_ok(
  $$ insert into public.rooms (name) values (repeat('厨', 100)) $$,
  'as long a name as the app takes is fine'
);
select results_eq(
  $$ select id from public.profiles $$,
  $$ values ('c2000000-0000-0000-0000-000000000003'::uuid) $$,
  'a stranger sees no profile but their own'
);
select throws_ok(
  $$ select public.invite_to_room('d2000000-0000-0000-0000-000000000004', 'fix-x@test.com') $$,
  '42501', null, 'a stranger can''t invite anyone to a room that isn''t theirs'
);
select throws_ok(
  $$ insert into public.room_invites (room_id, email, invited_by) values
     ('d2000000-0000-0000-0000-000000000005', 'fix-b@test.com', 'a2000000-0000-0000-0000-000000000001') $$,
  '42501', null, 'nor send an invite in someone else''s name'
);

-- ============ being invited ============
set local "request.jwt.claims" to '{"sub":"a2000000-0000-0000-0000-000000000001","email":"fix-a@test.com"}';
select is(
  public.invite_to_room('d2000000-0000-0000-0000-000000000004', ' Fix-B@Test.com '), 'invited',
  'the owner invites B, however the address is written'
);
select throws_ok(
  $$ select public.invite_to_room('d2000000-0000-0000-0000-000000000004', 'not an address') $$,
  '22023', null, 'what isn''t an e-mail address is refused'
);
select is(
  public.invite_to_room('d2000000-0000-0000-0000-000000000004', 'fix-a@test.com'), 'member',
  'inviting someone who''s in the room says so'
);

-- Someone signed in without an e-mail address (by phone, say).
set local "request.jwt.claims" to '{"sub":"c2000000-0000-0000-0000-000000000003"}';
select throws_ok(
  $$ select public.accept_room_invite((select id from public.room_invites limit 1)) $$,
  'P0001', null, 'someone without an e-mail address can''t find B''s invite'
);
reset role;
select set_config('test.invite', (select id::text from public.room_invites where email = 'fix-b@test.com'), true);
set local role authenticated;
select throws_ok(
  $$ select public.accept_room_invite(current_setting('test.invite')::uuid) $$,
  'P0001', 'invite is not for you', 'nor accept it, given its id'
);

set local "request.jwt.claims" to '{"sub":"b2000000-0000-0000-0000-000000000002","email":"fix-b@test.com"}';
select throws_ok(
  $$ update public.room_invites set status = 'declined', room_id = 'd2000000-0000-0000-0000-000000000005' $$,
  'P0001', null, 'B can''t move their invite to another room'
);
select is_empty( $$ select room_id from public.room_members $$, 'B isn''t in the room yet' );
select lives_ok( $$ update public.room_invites set status = 'declined' $$, 'B turns it down' );
select is_empty( $$ select * from public.my_pending_invites() $$, 'so it no longer waits for them' );

set local "request.jwt.claims" to '{"sub":"a2000000-0000-0000-0000-000000000001","email":"fix-a@test.com"}';
select is(
  public.invite_to_room('d2000000-0000-0000-0000-000000000004', 'fix-b@test.com'), 'invited',
  'the owner can invite B again'
);
set local "request.jwt.claims" to '{"sub":"b2000000-0000-0000-0000-000000000002","email":"fix-b@test.com"}';
select results_eq(
  $$ select room_name from public.my_pending_invites() $$, $$ values ('Family') $$, 'and it waits for them again'
);
select lives_ok( $$ select public.accept_room_invite(current_setting('test.invite')::uuid) $$, 'B accepts it' );
select results_eq(
  $$ select id from public.profiles order by id $$,
  $$ values ('a2000000-0000-0000-0000-000000000001'::uuid), ('b2000000-0000-0000-0000-000000000002'::uuid) $$,
  'now B sees who''s in the room with them, and nobody else'
);
select throws_ok(
  $$ insert into public.shopping_list_items (name, room_id, user_id) values
     ('milk', 'd2000000-0000-0000-0000-000000000004', 'a2000000-0000-0000-0000-000000000001') $$,
  '42501', null, 'B can''t add to the room''s list in A''s name'
);
select lives_ok(
  $$ insert into public.shopping_list_items (name, room_id) values ('milk', 'd2000000-0000-0000-0000-000000000004') $$,
  'but can in their own'
);
delete from public.room_members where user_id = 'b2000000-0000-0000-0000-000000000002';
set local "request.jwt.claims" to '{"sub":"a2000000-0000-0000-0000-000000000001","email":"fix-a@test.com"}';
select is(
  public.invite_to_room('d2000000-0000-0000-0000-000000000004', 'fix-b@test.com'), 'invited',
  'someone who left can be invited back'
);
reset role;

-- ============ photos ============
insert into storage.objects (bucket_id, name, owner_id) values
  ('recipe-images', 'a2000000-0000-0000-0000-000000000001/sauce.jpg', 'a2000000-0000-0000-0000-000000000001');
set local role anon;
set local "request.jwt.claims" to '{}';
select is_empty( $$ select name from storage.objects where bucket_id = 'recipe-images' $$, 'a visitor can''t list the photos' );
reset role;
set local role authenticated;
set local "request.jwt.claims" to '{"sub":"c2000000-0000-0000-0000-000000000003","email":"fix-x@test.com"}';
select is_empty( $$ select name from storage.objects where bucket_id = 'recipe-images' $$, 'nor can a stranger' );
set local "request.jwt.claims" to '{"sub":"a2000000-0000-0000-0000-000000000001","email":"fix-a@test.com"}';
select results_eq(
  $$ select name from storage.objects where bucket_id = 'recipe-images' $$,
  $$ values ('a2000000-0000-0000-0000-000000000001/sauce.jpg') $$, 'their owner sees their own'
);
reset role;
select ok((select public from storage.buckets where id = 'recipe-images'), 'the photos still show from their address');

-- Signing up still makes a profile, and a room its owner's membership, though
-- nobody may call the functions that do it.
select is( (select count(*) from public.profiles where id::text like '%2000000-0000-0000-0000-00000000000%'), 3::bigint, 'signing up makes a profile' );
select is(
  (select role from public.room_members where room_id = 'd2000000-0000-0000-0000-000000000005'), 'owner',
  'making a room makes its owner a member'
);

select * from finish();
rollback;
