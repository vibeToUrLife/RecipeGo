-- Finding a recipe again: by the kind of dish, or among the ones you like best.

-- The recipes you like best. In a room too each marks their own, and sees only
-- those.
create table public.recipe_favourites (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  recipe_id uuid not null references public.recipes(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, recipe_id)
);
create index recipe_favourites_recipe_id_idx on public.recipe_favourites (recipe_id);
alter table public.recipe_favourites enable row level security;
create policy "favourites select" on public.recipe_favourites for select to authenticated
  using ( user_id = (select auth.uid()) );
create policy "favourites insert" on public.recipe_favourites for insert to authenticated
  with check ( user_id = (select auth.uid()) and public.can_access_recipe(recipe_id) );
create policy "favourites delete" on public.recipe_favourites for delete to authenticated
  using ( user_id = (select auth.uid()) );
grant select, insert, delete on public.recipe_favourites to authenticated;

-- What kind of dish it is, once someone has picked one. Until then it's null,
-- and the app tells from the name and ingredients (src/lib/recipe/guess-category.ts).
alter table public.recipes add column category text
  check ( category in ('meat', 'seafood', 'egg', 'vegetable', 'soup', 'staple', 'dessert', 'drink', 'sauce', 'other') );

-- Saving a recipe saves its kind too. The site as it was, which doesn't send
-- one, still saves with it for a few minutes: that leaves the kind as it is.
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
      (title, description, servings, prep_minutes, cook_minutes, difficulty, category, source_url, image_path, room_id)
    values (
      p_recipe ->> 'title', p_recipe ->> 'description', (p_recipe ->> 'servings')::int,
      (p_recipe ->> 'prep_minutes')::int, (p_recipe ->> 'cook_minutes')::int, p_recipe ->> 'difficulty',
      p_recipe ->> 'category', p_recipe ->> 'source_url', p_recipe ->> 'image_path', v_room)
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
      category = case when p_recipe ? 'category' then p_recipe ->> 'category' else r.category end,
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
