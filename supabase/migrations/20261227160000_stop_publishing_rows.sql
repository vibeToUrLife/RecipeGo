-- The second half of 20261227150000_tell_open_pages.sql. The pages now listen
-- to what the database tells them there, so the rows themselves needn't go out
-- any more: with them went, to every account that asked, word of each deletion.
-- Kept apart, for the site that's live to have moved over first.
do $$
declare
  t text;
begin
  -- One made for all tables can't leave any out.
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime' and puballtables) then
    drop publication supabase_realtime;
    create publication supabase_realtime;
  end if;
  foreach t in array array['recipes', 'shopping_list_items', 'meal_plan_entries', 'room_members', 'room_invites', 'rooms'] loop
    if exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t
    ) then
      execute format('alter publication supabase_realtime drop table public.%I', t);
    end if;
    -- Nor do their old values, noted down whole with every change for it.
    execute format('alter table public.%I replica identity default', t);
  end loop;
end $$;
