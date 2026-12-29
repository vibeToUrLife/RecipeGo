-- Something added to a shopping list is on the page at once, before it's saved,
-- and someone quick ticks it, changes its amount or takes it off meanwhile. So
-- the page gives it its id, for that to be the same item, rather than one it
-- only hears of once the list comes back.
--
-- An item without one still gets its own. The rest is as it was
-- (20261227130000_atomic_saves.sql).
create or replace function public.add_to_shopping_list(p_room uuid, p_items jsonb)
returns void language plpgsql security invoker set search_path = '' as $$
declare
  v_me uuid := (select auth.uid());
  v_row uuid;
  i record;
begin
  -- One at a time per list, so two people adding the same thing at once make
  -- one row of it.
  perform pg_advisory_xact_lock(hashtextextended('shopping list ' || coalesce(p_room, v_me)::text, 0));
  for i in
    select * from jsonb_to_recordset(p_items)
      as x(id uuid, name text, quantity numeric, unit text, category text, is_food boolean, source_recipe_ids uuid[])
  loop
    select s.id into v_row
    from public.shopping_list_items s
    where not s.checked and s.is_food = i.is_food
      and ((p_room is null and s.room_id is null and s.user_id = v_me) or s.room_id = p_room)
      and lower(regexp_replace(btrim(s.name), '\s+', ' ', 'g')) = lower(regexp_replace(btrim(i.name), '\s+', ' ', 'g'))
      and s.unit is not distinct from i.unit
    order by s.created_at, s.id
    limit 1;
    if found then
      update public.shopping_list_items s set
        -- An amount added to a row without one is all that's known of it.
        total_quantity = case
          when s.total_quantity is null then i.quantity
          when i.quantity is null then s.total_quantity
          else round(s.total_quantity + i.quantity, 2) end,
        source_recipe_ids = array(
          select distinct unnest(s.source_recipe_ids || coalesce(i.source_recipe_ids, '{}')))
      where s.id = v_row;
    else
      insert into public.shopping_list_items
        (id, name, total_quantity, unit, category, is_food, source_recipe_ids, room_id)
      values (
        coalesce(i.id, gen_random_uuid()), i.name, i.quantity, i.unit, coalesce(i.category, 'Other'), i.is_food,
        coalesce(i.source_recipe_ids, '{}'), p_room);
    end if;
  end loop;
end; $$;
