-- Someone taken out of a room could get straight back in by its link, by asking
-- at that very moment: the link was still there when they asked, and joining
-- waited until they were out. So it's looked for once more after that.
create or replace function public.join_by_link(p_token uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_room uuid;
begin
  select l.room_id into v_room from public.room_links l
  where l.token = p_token and l.expires_at > now();
  if v_room is null then raise exception 'this link no longer works'; end if;
  insert into public.room_members (room_id, user_id, role)
  values (v_room, (select auth.uid()), 'member')
  on conflict (room_id, user_id) do nothing;
  -- That waits for someone who is just being taken out, which ends the link.
  if not exists (select from public.room_links l where l.token = p_token) then
    raise exception 'this link no longer works';
  end if;
  -- An invite by email to the same room has nothing left to ask.
  update public.room_invites set status = 'accepted'
  where room_id = v_room and status = 'pending' and lower(email) = lower((select auth.email()));
  return v_room;
end; $$;
