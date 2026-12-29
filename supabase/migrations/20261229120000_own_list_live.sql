-- Your own shopping list, live. A room's has been so for its members since
-- 20261227150000_tell_open_pages.sql, and so has your own plan; what was added
-- to your own list on a computer didn't show on the phone with that list open.
-- It's told on the same channel as your plan: both are for you alone.
do $$
declare
  channel constant text := 'coalesce(''room:'' || room_id, ''plan:'' || user_id)';
begin
  drop trigger if exists tell_open_pages_insert on public.shopping_list_items;
  drop trigger if exists tell_open_pages_update on public.shopping_list_items;
  drop trigger if exists tell_open_pages_delete on public.shopping_list_items;
  execute format('create trigger tell_open_pages_insert after insert on public.shopping_list_items referencing new table as new_rows
    for each statement execute function public.tell_open_pages(%L)', channel);
  execute format('create trigger tell_open_pages_update after update on public.shopping_list_items referencing old table as old_rows new table as new_rows
    for each statement execute function public.tell_open_pages(%L)', channel);
  execute format('create trigger tell_open_pages_delete after delete on public.shopping_list_items referencing old table as old_rows
    for each statement execute function public.tell_open_pages(%L)', channel);
end $$;
