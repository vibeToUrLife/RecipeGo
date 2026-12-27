-- Live pages, without telling anyone else. Until now a page heard of changes
-- from Supabase's copy of the rows themselves (the supabase_realtime
-- publication), which keeps to the row policies for what's added and changed,
-- but not for what's deleted: every account with the app heard of each deletion
-- anywhere, and by asking only for those that match a guess could find out what
-- had been deleted.
--
-- Now the database tells the open pages itself, on a channel of their own for
-- each room, and for each person's own plan, that something has changed. Not
-- what: the page asks the server for itself again, which knows who may see what.

-- Who may listen: a room's members to the room's channel, and everyone to that
-- of their own plan. Supabase asks as they join it, and again now and then.
drop policy if exists "hear of changes" on realtime.messages;
create policy "hear of changes" on realtime.messages for select to authenticated using (
  extension = 'broadcast' and (
    (select realtime.topic()) = 'plan:' || (select auth.uid())
    or exists (
      select 1 from public.room_members m
      where m.user_id = (select auth.uid()) and 'room:' || m.room_id = (select realtime.topic())
    )
  )
);

-- Run once for each statement that changes one of the tables below, however
-- many rows it does. The trigger's argument works out a row's channel (null: no
-- page listens for it). Both the old and the new, for what moves between rooms.
create or replace function public.tell_open_pages()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  channel text;
begin
  for channel in execute format(
    case tg_op
      when 'INSERT' then 'select distinct %1$s from new_rows'
      when 'DELETE' then 'select distinct %1$s from old_rows'
      else 'select %1$s from old_rows union select %1$s from new_rows'
    end, tg_argv[0])
  loop
    if channel is not null then perform realtime.send('{}', 'changed', channel, true); end if;
  end loop;
  return null;
exception when others then
  -- The change itself matters more than others hearing of it at once.
  raise warning 'Could not tell the open pages: %', sqlerrm;
  return null;
end $$;
revoke execute on function public.tell_open_pages() from public, anon, authenticated;

do $$
declare
  told record;
begin
  for told in select * from (values
    ('rooms',               '''room:'' || id'),
    ('room_members',        '''room:'' || room_id'),
    ('room_invites',        '''room:'' || room_id'),
    ('recipes',             '''room:'' || room_id'),
    ('shopping_list_items', '''room:'' || room_id'),
    ('meal_plan_entries',   'coalesce(''room:'' || room_id, ''plan:'' || user_id)')
  ) as t(table_name, channel) loop
    execute format('drop trigger if exists tell_open_pages_insert on public.%I', told.table_name);
    execute format('drop trigger if exists tell_open_pages_update on public.%I', told.table_name);
    execute format('drop trigger if exists tell_open_pages_delete on public.%I', told.table_name);
    execute format('create trigger tell_open_pages_insert after insert on public.%I referencing new table as new_rows
      for each statement execute function public.tell_open_pages(%L)', told.table_name, told.channel);
    execute format('create trigger tell_open_pages_update after update on public.%I referencing old table as old_rows new table as new_rows
      for each statement execute function public.tell_open_pages(%L)', told.table_name, told.channel);
    execute format('create trigger tell_open_pages_delete after delete on public.%I referencing old table as old_rows
      for each statement execute function public.tell_open_pages(%L)', told.table_name, told.channel);
  end loop;
end $$;
