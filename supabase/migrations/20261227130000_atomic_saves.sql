-- Saves that take several steps, each now done by one function: either all of it
-- happens or none of it does. Made from the app one request at a time, a
-- connection that dropped half-way left a recipe with no ingredients, or an
-- empty shopping list. They run as whoever calls them, so the access rules
-- (RLS) decide what they may touch, the same as before.

-- ============ a recipe, with its ingredients and steps ============
-- Makes a recipe (p_id null) or replaces one. Answers with its id and
--   'saved'
--   'gone'     it has been deleted, or isn't yours to change
--   'changed'  someone else saved it since you opened it: p_seen is the
--              updated_at you were shown, and what it is now comes back, to send
--              if it's to be saved over all the same
-- Leaving image_path out of p_recipe keeps the photo the recipe has.
create or replace function public.save_recipe(
  p_id uuid,
  p_recipe jsonb,
  p_ingredients jsonb,
  p_steps jsonb,
  p_seen timestamptz default null
) returns jsonb language plpgsql security invoker set search_path = '' as $$
declare
  v_id uuid := p_id;
  v_room uuid := (p_recipe ->> 'room_id')::uuid;
  v_updated timestamptz;
begin
  if v_id is null then
    insert into public.recipes
      (title, description, servings, prep_minutes, cook_minutes, difficulty, source_url, image_path, room_id)
    values (
      p_recipe ->> 'title', p_recipe ->> 'description', (p_recipe ->> 'servings')::int,
      (p_recipe ->> 'prep_minutes')::int, (p_recipe ->> 'cook_minutes')::int, p_recipe ->> 'difficulty',
      p_recipe ->> 'source_url', p_recipe ->> 'image_path', v_room)
    returning id into v_id;
  else
    -- Held until the end, so two saves at once go one after the other.
    select r.updated_at into v_updated from public.recipes r where r.id = v_id for update;
    if not found then
      return jsonb_build_object('status', 'gone');
    end if;
    if p_seen is not null and v_updated is distinct from p_seen then
      return jsonb_build_object('status', 'changed', 'id', v_id, 'updated_at', v_updated);
    end if;
    update public.recipes r set
      title = p_recipe ->> 'title',
      description = p_recipe ->> 'description',
      servings = (p_recipe ->> 'servings')::int,
      prep_minutes = (p_recipe ->> 'prep_minutes')::int,
      cook_minutes = (p_recipe ->> 'cook_minutes')::int,
      difficulty = p_recipe ->> 'difficulty',
      source_url = p_recipe ->> 'source_url',
      image_path = case when p_recipe ? 'image_path' then p_recipe ->> 'image_path' else r.image_path end,
      room_id = v_room,
      -- Out of a room and into your own recipes, it becomes yours.
      user_id = case when v_room is null then (select auth.uid()) else r.user_id end,
      updated_at = clock_timestamp()
    where r.id = v_id;
    delete from public.ingredients where recipe_id = v_id;
    delete from public.steps where recipe_id = v_id;
  end if;

  insert into public.ingredients (recipe_id, name, quantity, unit, category, position)
  select v_id, i.name, i.quantity, i.unit, coalesce(i.category, 'Other'), i.position
  from jsonb_to_recordset(p_ingredients)
    as i(name text, quantity numeric, unit text, category text, position int);
  insert into public.steps (recipe_id, step_number, text, image_path)
  select v_id, s.step_number, s.text, s.image_path
  from jsonb_to_recordset(p_steps)
    as s(step_number int, text text, image_path text);

  return jsonb_build_object('status', 'saved', 'id', v_id);
end; $$;

-- ============ adding to a shopping list ============
-- Puts items on your own list (p_room null) or a room's. One that's already
-- there unticked, under the same name and in the same unit, has the amount added
-- to it and stays the same row, so a tick someone is making on it (or has made
-- with no signal, to be sent later) still finds it. The app used to take the
-- whole list off and put it back.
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
      as x(name text, quantity numeric, unit text, category text, is_food boolean, source_recipe_ids uuid[])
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
        (name, total_quantity, unit, category, is_food, source_recipe_ids, room_id)
      values (
        i.name, i.quantity, i.unit, coalesce(i.category, 'Other'), i.is_food,
        coalesce(i.source_recipe_ids, '{}'), p_room);
    end if;
  end loop;
end; $$;

-- ============ finishing a shop ============
-- Files the food that was bought under your ingredients and takes the ticked
-- items off the list: those given, so one ticked since isn't lost. Answers how
-- many came off.
create or replace function public.complete_shopping(p_items uuid[], p_foods text[])
returns integer language plpgsql security invoker set search_path = '' as $$
declare n integer;
begin
  insert into public.pantry_items (name)
  select distinct f from unnest(p_foods) as f where f <> ''
  on conflict do nothing;
  delete from public.shopping_list_items s where s.id = any(p_items) and s.checked;
  get diagnostics n = row_count;
  return n;
end; $$;

revoke execute on function
  public.save_recipe(uuid, jsonb, jsonb, jsonb, timestamptz),
  public.add_to_shopping_list(uuid, jsonb),
  public.complete_shopping(uuid[], text[])
  from public, anon;
grant execute on function
  public.save_recipe(uuid, jsonb, jsonb, jsonb, timestamptz),
  public.add_to_shopping_list(uuid, jsonb),
  public.complete_shopping(uuid[], text[])
  to authenticated, service_role;
