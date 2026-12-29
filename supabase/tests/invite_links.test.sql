-- supabase/tests/invite_links.test.sql
-- pgTAP: a room's invite link lets in whoever was sent it, for as long as its
-- owner wants it to, and nobody else.
--
-- Run with:  supabase test db
-- (see rooms_rls.test.sql for how a user is simulated)
begin;
select plan(42);

--   A  owner of the room   B  a member   C  someone sent the link   X  a stranger
insert into auth.users (
  instance_id, id, aud, role, email, encrypted_password,
  email_confirmed_at, created_at, updated_at,
  raw_app_meta_data, raw_user_meta_data,
  confirmation_token, email_change, email_change_token_new, recovery_token
)
select '00000000-0000-0000-0000-000000000000', id::uuid, 'authenticated', 'authenticated', email, '',
  now(), now(), now(), '{"provider":"email","providers":["email"]}'::jsonb, jsonb_build_object('full_name', name), '', '', '', ''
from (values
  ('a6000000-0000-0000-0000-000000000001', 'link-a@test.com', 'Ana'),
  ('b6000000-0000-0000-0000-000000000002', 'link-b@test.com', 'Bo'),
  ('c6000000-0000-0000-0000-000000000003', 'Link-C@test.com', 'Cy'),
  ('d6000000-0000-0000-0000-000000000004', 'link-x@test.com', 'Xi')) as u(id, email, name);
insert into public.rooms (id, name, owner_id) values
  ('e6000000-0000-0000-0000-000000000001', 'Family', 'a6000000-0000-0000-0000-000000000001'),
  ('e6000000-0000-0000-0000-000000000002', 'Not theirs', 'd6000000-0000-0000-0000-000000000004');
insert into public.room_members (room_id, user_id, role) values
  ('e6000000-0000-0000-0000-000000000001', 'b6000000-0000-0000-0000-000000000002', 'member');

create function pg_temp.act_as(who text) returns void language sql security definer as $$
  select set_config('request.jwt.claims', json_build_object('sub', id, 'email', lower(email), 'role', 'authenticated')::text, true)
  from auth.users where lower(email) = 'link-' || who || '@test.com' $$;
grant execute on function pg_temp.act_as(text) to authenticated;
-- Only the database's owner sees every link.
create function pg_temp.the_link() returns uuid language sql security definer as $$
  select token from public.room_links where room_id = 'e6000000-0000-0000-0000-000000000001' $$;
grant execute on function pg_temp.the_link() to authenticated;

-- ============ whose it is ============
set local role authenticated;
select pg_temp.act_as('b');
select throws_ok( $$ select public.room_link('e6000000-0000-0000-0000-000000000001') $$, '42501', null, 'a member can''t make a link' );
select pg_temp.act_as('x');
select throws_ok( $$ select public.room_link('e6000000-0000-0000-0000-000000000001') $$, '42501', null, 'nor can a stranger' );
select throws_ok( $$ insert into public.room_links (room_id) values ('e6000000-0000-0000-0000-000000000001') $$, '42501', null, 'or write one in' );
select pg_temp.act_as('a');
select throws_ok( $$ insert into public.room_links (room_id) values ('e6000000-0000-0000-0000-000000000001') $$, '42501', null, 'nor the owner, to choose what it says' );
select isnt( public.room_link('e6000000-0000-0000-0000-000000000001'), null, 'the owner can make one' );
select is( public.room_link('e6000000-0000-0000-0000-000000000001'), pg_temp.the_link(), 'and is given the same one the next time' );
select results_eq( $$ select token from public.room_links $$, $$ select pg_temp.the_link() $$, 'the owner sees it' );
select throws_ok( $$ update public.room_links set expires_at = now() + interval '10 years' $$, '42501', null, 'but can''t make it last' );
select pg_temp.act_as('b');
select is_empty( $$ select * from public.room_links $$, 'a member doesn''t see it' );
delete from public.room_links;
select isnt( pg_temp.the_link(), null, 'or get to stop it' );

-- ============ someone it was sent to ============
select pg_temp.act_as('c');
select is_empty( $$ select * from public.room_links $$, 'who has it can''t see the links there are' );
select results_eq( $$ select room_name, owner_name, joined from public.room_of_link(pg_temp.the_link()) $$,
  $$ values ('Family', 'Ana', false) $$, 'only where theirs leads, and whose it is' );
select is_empty( $$ select * from public.room_of_link(gen_random_uuid()) $$, 'one made up leads nowhere' );
select throws_ok( $$ select public.join_by_link(gen_random_uuid()) $$, 'P0001', null, 'and lets no one in' );
select is_empty( $$ select * from public.rooms $$, 'looking isn''t joining' );
select pg_temp.act_as('a');
select is( public.invite_to_room('e6000000-0000-0000-0000-000000000001', 'link-c@test.com'), 'invited', 'they''re invited by email as well' );
select pg_temp.act_as('c');
select results_eq( $$ select room_name, invited_by_name from public.my_pending_invites() $$, $$ values ('Family', 'Ana') $$, 'which says who it''s from' );
select is( public.join_by_link(pg_temp.the_link()), 'e6000000-0000-0000-0000-000000000001'::uuid, 'they join by the link' );
select results_eq( $$ select name from public.rooms $$, $$ values ('Family') $$, 'and are in the room' );
select is_empty( $$ select * from public.my_pending_invites() $$, 'with nothing left to answer' );
select results_eq( $$ select joined from public.room_of_link(pg_temp.the_link()) $$, $$ values (true) $$, 'the link knows them' );
select lives_ok( $$ select public.join_by_link(pg_temp.the_link()) $$, 'and does nothing the second time' );
select results_eq( $$ select role from public.room_members where user_id = 'c6000000-0000-0000-0000-000000000003' $$, $$ values ('member') $$, 'they''re a member, once' );

-- ============ when it ends ============
delete from public.room_members where user_id = 'c6000000-0000-0000-0000-000000000003';
select isnt( pg_temp.the_link(), null, 'someone leaving is no reason to end it' );
select public.join_by_link(pg_temp.the_link());
select set_config('test.link', pg_temp.the_link()::text, true);
select pg_temp.act_as('a');
delete from public.room_members where user_id = 'c6000000-0000-0000-0000-000000000003';
select is( pg_temp.the_link(), null, 'someone taken out is' );
select pg_temp.act_as('c');
select throws_ok( $$ select public.join_by_link(current_setting('test.link')::uuid) $$, 'P0001', null, 'or they''d be straight back in' );
select pg_temp.act_as('a');
select isnt( public.room_link('e6000000-0000-0000-0000-000000000001'), current_setting('test.link')::uuid, 'the next one is another' );
delete from public.room_links;
select is( pg_temp.the_link(), null, 'the owner can stop it' );
select set_config('test.link', public.room_link('e6000000-0000-0000-0000-000000000001')::text, true);
reset role;
update public.room_links set expires_at = now() - interval '1 second';
set local role authenticated;
select pg_temp.act_as('c');
select is_empty( $$ select * from public.room_of_link(pg_temp.the_link()) $$, 'after its week it leads nowhere' );
select throws_ok( $$ select public.join_by_link(pg_temp.the_link()) $$, 'P0001', null, 'and lets no one in' );
select pg_temp.act_as('a');
select isnt( public.room_link('e6000000-0000-0000-0000-000000000001'), current_setting('test.link')::uuid, 'and the owner gets another in its place' );
-- Taken out at the very moment they ask, so that the link was still there when they did.
reset role;
create function pg_temp.out_meanwhile() returns trigger language plpgsql as $$
begin
  delete from public.room_links where room_id = new.room_id;
  return new;
end; $$;
create trigger out_meanwhile before insert on public.room_members for each row execute function pg_temp.out_meanwhile();
set local role authenticated;
select pg_temp.act_as('c');
select throws_ok( $$ select public.join_by_link(pg_temp.the_link()) $$, 'P0001', 'this link no longer works', 'someone just being taken out gets no further with it either' );
reset role;
select is_empty( $$ select * from public.room_members where user_id = 'c6000000-0000-0000-0000-000000000003' $$, 'and is out' );
drop trigger out_meanwhile on public.room_members;

-- ============ an account made on the way in ============
reset role;
create function pg_temp.sign_up(who text, link text) returns void language sql as $$
  insert into auth.users (instance_id, id, aud, role, email, encrypted_password, created_at, updated_at, raw_app_meta_data, raw_user_meta_data,
    confirmation_token, email_change, email_change_token_new, recovery_token)
  values ('00000000-0000-0000-0000-000000000000', gen_random_uuid(), 'authenticated', 'authenticated', who, '', now(), now(),
    '{"provider":"email","providers":["email"]}', jsonb_build_object('room_link', link), '', '', '', '') $$;
select pg_temp.sign_up('link-new@test.com', pg_temp.the_link()::text);
select results_eq( $$ select r.name, i.status from public.room_invites i join public.rooms r on r.id = i.room_id where i.email = 'link-new@test.com' $$,
  $$ values ('Family', 'pending') $$, 'signing up by the link keeps the invite for them, but doesn''t put them in the room' );
select pg_temp.sign_up('link-wrong@test.com', 'not a link');
update public.room_links set expires_at = now() - interval '1 second';
select pg_temp.sign_up('link-late@test.com', pg_temp.the_link()::text);
select is( (select count(*) from public.profiles p join auth.users u using (id) where u.email in ('link-new@test.com', 'link-wrong@test.com', 'link-late@test.com')),
  3::bigint, 'whatever they came by, they get their account' );
select is_empty( $$ select * from public.room_invites where email in ('link-wrong@test.com', 'link-late@test.com') $$, 'without an invite, if it was no good' );

-- ============ telling the phone of someone invited ============
insert into public.push_subscriptions (endpoint, user_id, p256dh, auth) values
  ('https://fcm.googleapis.com/c', 'c6000000-0000-0000-0000-000000000003', 'k', 's'),
  ('https://fcm.googleapis.com/x', 'd6000000-0000-0000-0000-000000000004', 'k', 's');
select is_empty( $$ select * from public.phones_to_invite('e6000000-0000-0000-0000-000000000001', 'link-x@test.com') $$, 'no phone of someone who wasn''t invited' );
update public.room_invites set status = 'pending' where email = 'link-c@test.com';
select results_eq( $$ select endpoint from public.phones_to_invite('e6000000-0000-0000-0000-000000000001', ' Link-C@Test.com') $$,
  $$ values ('https://fcm.googleapis.com/c') $$, 'that of someone who was' );
insert into public.room_invites (room_id, email, invited_by) values
  ('e6000000-0000-0000-0000-000000000002', 'link-c@test.com', 'd6000000-0000-0000-0000-000000000004');
select is_empty( $$ select * from public.phones_to_invite('e6000000-0000-0000-0000-000000000002', 'link-c@test.com') $$, 'but not again within the hour, whoever it''s from' );
update public.push_subscriptions set invited_at = now() - interval '61 minutes';
select results_eq( $$ select endpoint from public.phones_to_invite('e6000000-0000-0000-0000-000000000002', 'link-c@test.com') $$,
  $$ values ('https://fcm.googleapis.com/c') $$, 'after it, yes' );
select ok( has_function_privilege('service_role', 'public.phones_to_invite(uuid, text)', 'execute'), 'for the server' );
select ok( not has_function_privilege('authenticated', 'public.phones_to_invite(uuid, text)', 'execute'), 'and only the server' );

select * from finish();
rollback;
