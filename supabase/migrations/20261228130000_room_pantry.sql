-- What there is at home, shared by everyone in a room. Until now each had only a
-- list of their own, so what one of them bought for the room showed as at home
-- to nobody else. One's own stays as it is.
create table public.room_pantry_items (
  room_id uuid not null references public.rooms(id) on delete cascade,
  name text not null constraint room_pantry_items_name_length check ( char_length(name) <= 2000 ),
  amount text constraint room_pantry_items_amount_length check ( char_length(amount) <= 1000 ),
  created_at timestamptz not null default now(),
  primary key (room_id, name)
);
alter table public.room_pantry_items enable row level security;
create policy "room pantry select" on public.room_pantry_items for select to authenticated
  using ( public.is_room_member(room_id) );
create policy "room pantry insert" on public.room_pantry_items for insert to authenticated
  with check ( public.is_room_member(room_id) );
create policy "room pantry update" on public.room_pantry_items for update to authenticated
  using ( public.is_room_member(room_id) ) with check ( public.is_room_member(room_id) );
create policy "room pantry delete" on public.room_pantry_items for delete to authenticated
  using ( public.is_room_member(room_id) );

-- The room's open pages hear of it (see 20261227150000_tell_open_pages.sql).
create trigger tell_open_pages_insert after insert on public.room_pantry_items referencing new table as new_rows
  for each statement execute function public.tell_open_pages('''room:'' || room_id');
create trigger tell_open_pages_update after update on public.room_pantry_items referencing old table as old_rows new table as new_rows
  for each statement execute function public.tell_open_pages('''room:'' || room_id');
create trigger tell_open_pages_delete after delete on public.room_pantry_items referencing old table as old_rows
  for each statement execute function public.tell_open_pages('''room:'' || room_id');

-- Finishing a shop now files the food where the list belongs: under the room's
-- ingredients, or without a room your own. It's one function with a default, as
-- the site as it was, which doesn't say, still calls it for a few minutes.
drop function public.complete_shopping(uuid[], text[]);
create function public.complete_shopping(p_items uuid[], p_foods text[], p_room uuid default null)
returns integer language plpgsql security invoker set search_path = '' as $$
declare n integer;
begin
  if p_room is null then
    insert into public.pantry_items (name)
    select distinct f from unnest(p_foods) as f where f <> ''
    on conflict do nothing;
  else
    insert into public.room_pantry_items (room_id, name)
    select distinct p_room, f from unnest(p_foods) as f where f <> ''
    on conflict do nothing;
  end if;
  delete from public.shopping_list_items s where s.id = any(p_items) and s.checked;
  get diagnostics n = row_count;
  return n;
end; $$;
revoke execute on function public.complete_shopping(uuid[], text[], uuid) from public, anon;
grant execute on function public.complete_shopping(uuid[], text[], uuid) to authenticated, service_role;
