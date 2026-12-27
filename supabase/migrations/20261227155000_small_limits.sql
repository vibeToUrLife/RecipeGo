-- Limits that were missing. In the app itself nobody runs into them: they're
-- for what a request made by hand could do, with a signed-in person's own key.

-- ============ who sees whom a room has invited ============
-- An invite has somebody's e-mail address in it. The app only shows a room's
-- invites to its owner, who sent them, but any member could ask for them.
alter policy "invites select" on public.room_invites
  using ( public.is_room_owner(room_id) or lower(email) = lower((select auth.email())) );

-- ============ planning a meal ============
-- Only of a recipe you can see. Any other made a meal without a name on the plan.
alter policy "plan insert" on public.meal_plan_entries
  with check ( user_id = (select auth.uid()) and (room_id is null or public.is_room_member(room_id))
               and public.can_access_recipe(recipe_id) );

-- ============ tags ============
-- The app has none. Its two tables for them stay, but nobody has any use for them.
revoke all on public.tags, public.recipe_tags from authenticated;

-- ============ how long a text can be, and how big an amount ============
-- What one member puts in a room, everyone in it opens. A name of many
-- megabytes, or an amount without end ('Infinity' is one the database takes),
-- kept the page it's on from opening, also for whoever wanted to take it off.
-- These are far past what the app itself takes. Not valid: what's there already
-- is left alone till it's changed.
do $$
declare
  one record;
begin
  for one in select * from (values
    ('profiles', 'display_name', 200),
    ('profiles', 'avatar_url', 2000),
    ('room_invites', 'email', 320),
    ('recipes', 'title', 1000),
    ('recipes', 'description', 20000),
    ('recipes', 'image_path', 1000),
    ('recipes', 'source_url', 5000),
    ('ingredients', 'name', 2000),
    ('ingredients', 'unit', 100),
    ('ingredients', 'category', 100),
    ('steps', 'text', 20000),
    ('steps', 'image_path', 1000),
    ('shopping_list_items', 'name', 2000),
    ('shopping_list_items', 'unit', 100),
    ('shopping_list_items', 'category', 100),
    ('pantry_items', 'name', 2000),
    ('pantry_items', 'amount', 1000),
    ('meal_plan_entries', 'note', 2000)
  ) as t(table_name, column_name, longest) loop
    execute format('alter table public.%I add constraint %I check ( char_length(%I) <= %s ) not valid',
      one.table_name, one.table_name || '_' || one.column_name || '_length', one.column_name, one.longest);
  end loop;
end $$;
alter table public.ingredients add constraint ingredients_quantity_size
  check ( quantity between -1e12 and 1e12 ) not valid;
alter table public.shopping_list_items add constraint shopping_list_items_total_quantity_size
  check ( total_quantity between -1e12 and 1e12 ) not valid;
alter table public.shopping_list_items add constraint shopping_list_items_source_recipe_ids_length
  check ( cardinality(source_recipe_ids) <= 1000 ) not valid;

-- Someone's name comes with them when they sign up, and is cut to fit: refused,
-- it would keep them from signing up at all.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, display_name, avatar_url)
  values (
    new.id,
    left(coalesce(new.raw_user_meta_data ->> 'full_name', split_part(new.email, '@', 1)), 200),
    left(new.raw_user_meta_data ->> 'avatar_url', 2000)
  );
  return new;
end;
$$;

-- ============ imports a minute ============
-- To import a recipe the server fetches a page of somebody's choosing, so each
-- person has ten a minute. Counted here, as the app runs on several servers at
-- once, and each only knew of those that came to it.
create table public.import_turns (
  user_id uuid primary key references auth.users(id) on delete cascade,
  since timestamptz not null default now(),
  taken int not null default 1
);
-- No policy: only the function below gets to it.
alter table public.import_turns enable row level security;
revoke all on public.import_turns from anon, authenticated;

-- Takes one of them, and says how many seconds to wait first: 0 for none.
create function public.take_import_turn()
returns int language sql security definer set search_path = '' as $$
  insert into public.import_turns as t (user_id) values ((select auth.uid()))
  on conflict (user_id) do update set
    taken = case when t.since > now() - interval '1 minute' then t.taken + 1 else 1 end,
    since = case when t.since > now() - interval '1 minute' then t.since else now() end
  returning case when taken > 10 then ceil(extract(epoch from since + interval '1 minute' - now()))::int else 0 end;
$$;
revoke execute on function public.take_import_turn() from public, anon;
grant execute on function public.take_import_turn() to authenticated;

-- ============ phones a person ============
-- Each change in a room goes to every phone of its other members. Twenty of
-- each person's are kept: the one just saved, and the newest of the rest.
create function public.keep_newest_phones()
returns trigger language plpgsql set search_path = '' as $$
begin
  delete from public.push_subscriptions where endpoint in (
    select s.endpoint from public.push_subscriptions s
    where s.user_id = new.user_id and s.endpoint <> new.endpoint
    order by s.created_at desc offset 19);
  return null;
end;
$$;
revoke execute on function public.keep_newest_phones() from public, anon, authenticated;
create trigger keep_newest_phones after insert or update of user_id on public.push_subscriptions
  for each row execute function public.keep_newest_phones();
