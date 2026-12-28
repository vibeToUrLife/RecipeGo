-- Invites that reach people. One only showed on the page of rooms, to whoever
-- happened to look there. Now every page says so, their phone is told, and a
-- room has a link its owner can send in a chat.

-- ============ the invites waiting for you ============
-- With who they're from: the invited aren't in the room yet, so they can't read
-- the name themselves.
drop function public.my_pending_invites();
create function public.my_pending_invites()
returns table (id uuid, room_id uuid, room_name text, invited_by_name text, created_at timestamptz)
language sql security definer stable set search_path = '' as $$
  select i.id, i.room_id, r.name, p.display_name, i.created_at
  from public.room_invites i
  join public.rooms r on r.id = i.room_id
  left join public.profiles p on p.id = i.invited_by
  where i.status = 'pending' and lower(i.email) = lower((select auth.email()))
  order by i.created_at;
$$;
revoke execute on function public.my_pending_invites() from public, anon;

-- When a phone was last told of an invite.
alter table public.push_subscriptions add column invited_at timestamptz;

-- The phones to tell of an invite: each once an hour at most, whoever invites
-- them and however often, as anyone who knows an address can. For the server
-- alone, since nobody else is to learn whether an address has an account here.
create function public.phones_to_invite(p_room uuid, p_email text)
returns setof public.push_subscriptions
language sql security definer set search_path = '' as $$
  update public.push_subscriptions s set invited_at = now()
  from public.room_invites i join auth.users u on lower(u.email) = lower(i.email)
  where i.room_id = p_room and lower(i.email) = lower(btrim(p_email)) and i.status = 'pending'
    and s.user_id = u.id and (s.invited_at is null or s.invited_at < now() - interval '1 hour')
  returning s.*;
$$;
revoke execute on function public.phones_to_invite(uuid, text) from public, anon, authenticated;
grant execute on function public.phones_to_invite(uuid, text) to service_role;

-- ============ a room's link ============
-- Whoever has it can join, for a week from when it was last sent. It's the
-- owner's to make and to stop, like every other invite.
create table public.room_links (
  room_id uuid primary key references public.rooms(id) on delete cascade,
  token uuid not null unique default gen_random_uuid(),
  expires_at timestamptz not null default now() + interval '7 days'
);
alter table public.room_links enable row level security;
create policy "links select" on public.room_links for select to authenticated using ( public.is_room_owner(room_id) );
create policy "links delete" on public.room_links for delete to authenticated using ( public.is_room_owner(room_id) );

-- The room's link, good for another week: the one it has, or a new one if it has
-- none that still works.
create function public.room_link(p_room uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_token uuid;
begin
  if not public.is_room_owner(p_room) then
    raise exception 'only the owner of a room can invite to it' using errcode = '42501';
  end if;
  insert into public.room_links as l (room_id) values (p_room)
  on conflict (room_id) do update set
    token = case when l.expires_at > now() then l.token else excluded.token end,
    expires_at = excluded.expires_at
  returning l.token into v_token;
  return v_token;
end; $$;

-- What a link leads to, for the page that asks whether to join.
create function public.room_of_link(p_token uuid)
returns table (room_id uuid, room_name text, owner_name text, joined boolean)
language sql security definer stable set search_path = '' as $$
  select r.id, r.name, p.display_name, public.is_room_member(r.id)
  from public.room_links l
  join public.rooms r on r.id = l.room_id
  left join public.profiles p on p.id = r.owner_id
  where l.token = p_token and l.expires_at > now();
$$;

create function public.join_by_link(p_token uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_room uuid;
begin
  select l.room_id into v_room from public.room_links l
  where l.token = p_token and l.expires_at > now();
  if v_room is null then raise exception 'this link no longer works'; end if;
  insert into public.room_members (room_id, user_id, role)
  values (v_room, (select auth.uid()), 'member')
  on conflict (room_id, user_id) do nothing;
  -- An invite by email to the same room has nothing left to ask.
  update public.room_invites set status = 'accepted'
  where room_id = v_room and status = 'pending' and lower(email) = lower((select auth.email()));
  return v_room;
end; $$;

-- Someone taken out of a room could otherwise walk straight back in.
create function public.end_room_link()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  delete from public.room_links l
  where l.room_id in (select o.room_id from old_rows o where o.user_id is distinct from (select auth.uid()));
  return null;
end; $$;
create trigger on_member_removed after delete on public.room_members referencing old table as old_rows
  for each statement execute function public.end_room_link();
revoke execute on function public.end_room_link() from public, anon, authenticated;

revoke execute on function public.room_link(uuid), public.room_of_link(uuid), public.join_by_link(uuid) from public, anon;
grant execute on function
  public.my_pending_invites(), public.room_link(uuid), public.room_of_link(uuid), public.join_by_link(uuid)
  to authenticated, service_role;

-- ============ signing up by a room's link ============
-- The email that confirms an address is often opened in another browser, which
-- knows nothing of the link they came by. So the sign-up brings it along, and
-- the room's invite is there wherever they log in.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, display_name, avatar_url)
  values (
    new.id,
    left(coalesce(new.raw_user_meta_data ->> 'full_name', split_part(new.email, '@', 1)), 200),
    left(new.raw_user_meta_data ->> 'avatar_url', 2000)
  );
  begin
    insert into public.room_invites (room_id, email, invited_by)
    select r.id, lower(new.email), r.owner_id
    from public.room_links l join public.rooms r on r.id = l.room_id
    where l.token::text = new.raw_user_meta_data ->> 'room_link' and l.expires_at > now() and new.email <> ''
    on conflict (room_id, email) do update
      set status = 'pending', invited_by = excluded.invited_by, created_at = now();
  exception when others then
    -- Having an account matters more: the link itself still works.
    raise warning 'Could not keep the invite of a new account: %', sqlerrm;
  end;
  return new;
end;
$$;
