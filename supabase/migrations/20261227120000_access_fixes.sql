-- Closes the holes in who can see and change what. Every change here works with
-- the app as it was before it, which is still the one running while this lands.

-- ============ rooms ============
-- Nobody is put in a room without saying yes. The app only ever adds a member
-- through two functions that run as the database's owner: handle_new_room (who
-- makes a room) and accept_room_invite (who an invite is for). The policy that
-- let a room's owner add anyone directly meant a stranger who had your user id
-- could put you in as many rooms as they liked, and send your phone
-- notifications from there.
drop policy if exists "members insert" on public.room_members;

-- An owner could also hand a room to someone who never agreed to have it.
drop policy if exists "rooms update" on public.rooms;
create policy "rooms update" on public.rooms for update to authenticated
  using ( public.is_room_owner(id) )
  with check ( owner_id = (select auth.uid()) );

-- A room's name shows on the page of whoever is invited to it, who may never
-- have heard of its owner: no longer than the app lets it be. Rooms there
-- already aren't checked until they're renamed.
alter table public.rooms drop constraint if exists rooms_name_length;
alter table public.rooms add constraint rooms_name_length check ( char_length(name) <= 100 ) not valid;

-- ============ profiles ============
-- Names were readable by anyone with an account, along with everyone's user id.
-- Now only by the people you share a room with, where they're shown.
create or replace function public.shares_room_with(p_user uuid)
returns boolean language sql security definer stable set search_path = '' as $$
  select exists (
    select 1
    from public.room_members mine
    join public.room_members theirs on theirs.room_id = mine.room_id
    where mine.user_id = (select auth.uid()) and theirs.user_id = p_user);
$$;
drop policy if exists "Profiles are viewable by authenticated users" on public.profiles;
drop policy if exists "Profiles are viewable by people in the same room" on public.profiles;
create policy "Profiles are viewable by people in the same room"
  on public.profiles for select to authenticated
  using ( id = (select auth.uid()) or public.shares_room_with(id) );

-- ============ invites ============
-- Someone signed in without an e-mail address passed this check, because
-- comparing with null is neither true nor false: hence "is distinct from".
create or replace function public.accept_room_invite(p_invite uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v_room uuid; v_email text;
begin
  select room_id, email into v_room, v_email
  from public.room_invites where id = p_invite and status = 'pending' for update;
  if v_room is null then raise exception 'invite not found or already handled'; end if;
  if lower(v_email) is distinct from lower((select auth.email())) then raise exception 'invite is not for you'; end if;
  insert into public.room_members (room_id, user_id, role)
  values (v_room, (select auth.uid()), 'member')
  on conflict (room_id, user_id) do nothing;
  update public.room_invites set status = 'accepted' where id = p_invite;
end; $$;

-- Invites someone, or invites them again: an invite that was declined, or
-- accepted by someone who has left since, is opened again. That used to fail
-- every time, because a policy only lets the person invited change an invite.
-- Says 'member' if they're in the room already, and 'invited' otherwise.
create or replace function public.invite_to_room(p_room uuid, p_email text)
returns text language plpgsql security definer set search_path = '' as $$
declare v_email text := lower(btrim(coalesce(p_email, '')));
begin
  if not public.is_room_owner(p_room) then
    raise exception 'only the owner of a room can invite to it' using errcode = '42501';
  end if;
  if length(v_email) > 254 or v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    raise exception 'not an e-mail address' using errcode = '22023';
  end if;
  if exists (
    select 1 from public.room_members m join auth.users u on u.id = m.user_id
    where m.room_id = p_room and lower(u.email) = v_email
  ) then
    return 'member';
  end if;
  insert into public.room_invites (room_id, email, invited_by)
  values (p_room, v_email, (select auth.uid()))
  on conflict (room_id, email) do update
    set status = 'pending', invited_by = excluded.invited_by, created_at = now();
  return 'invited';
end; $$;

drop policy if exists "invites insert" on public.room_invites;
create policy "invites insert" on public.room_invites for insert to authenticated
  with check ( public.is_room_owner(room_id) and invited_by = (select auth.uid()) and status = 'pending' );

-- Being invited lets you turn that invite down, and nothing more. It could also
-- be moved to another room, whose owner could then never invite you.
drop policy if exists "invites update" on public.room_invites;
create policy "invites update" on public.room_invites for update to authenticated
  using ( lower(email) = lower((select auth.email())) and status = 'pending' )
  with check ( lower(email) = lower((select auth.email())) and status = 'declined' );
create or replace function public.keep_invite_target()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.room_id is distinct from old.room_id or new.email is distinct from old.email then
    raise exception 'an invite can''t be moved to another room or person';
  end if;
  return new;
end; $$;
drop trigger if exists on_invite_updated on public.room_invites;
create trigger on_invite_updated before update on public.room_invites
  for each row execute procedure public.keep_invite_target();

-- ============ recipes, lists and plans ============
-- What you add is yours: a row put in a room couldn't be told apart from one
-- another member had added, by whoever set its user_id.
drop policy if exists "recipes insert" on public.recipes;
create policy "recipes insert" on public.recipes for insert to authenticated
  with check ( user_id = (select auth.uid()) and (room_id is null or public.is_room_member(room_id)) );
drop policy if exists "list insert" on public.shopping_list_items;
create policy "list insert" on public.shopping_list_items for insert to authenticated
  with check ( user_id = (select auth.uid()) and (room_id is null or public.is_room_member(room_id)) );
drop policy if exists "plan insert" on public.meal_plan_entries;
create policy "plan insert" on public.meal_plan_entries for insert to authenticated
  with check ( user_id = (select auth.uid()) and (room_id is null or public.is_room_member(room_id)) );

-- ============ photos ============
-- The bucket is public, so a photo shows from its address without any policy.
-- What this one added was listing them: anyone at all, signed in or not, could
-- see every photo's address, private recipes' included, filed under its owner's
-- user id. Storage only needs to show you your own, to replace or remove one.
drop policy if exists "Anyone can read recipe images" on storage.objects;
drop policy if exists "Users read own files" on storage.objects;
create policy "Users read own files" on storage.objects for select to authenticated
  using ( bucket_id = 'recipe-images' and (storage.foldername(name))[1] = (select auth.uid())::text );

-- ============ visitors without an account ============
-- They have no business in the database: every page but the login asks you to
-- sign in. The key they'd use is in every page's code, though, and with it they
-- could call these functions (one returns a whole recipe, given its id) and
-- listen for rows being deleted. The same goes for tables and functions added
-- later, unless they say otherwise.
revoke all on all tables in schema public from anon;
revoke all on all sequences in schema public from anon;
revoke execute on all functions in schema public from public, anon;
alter default privileges in schema public revoke all on tables from anon;
alter default privileges in schema public revoke all on sequences from anon;
alter default privileges in schema public revoke execute on functions from anon;
alter default privileges revoke execute on functions from public;
grant execute on function
  public.is_room_member(uuid), public.is_room_owner(uuid), public.can_access_recipe(uuid),
  public.shares_room_with(uuid), public.accept_room_invite(uuid), public.invite_to_room(uuid, text),
  public.my_pending_invites(), public.get_shareable_recipe(uuid)
  to authenticated, service_role;
-- These only ever run from their triggers, which don't ask who may call them.
revoke execute on function
  public.handle_new_user(), public.handle_new_room(), public.keep_invite_target()
  from authenticated;
