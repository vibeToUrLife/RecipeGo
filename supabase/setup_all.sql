-- RecipeGo — full database setup
-- Paste this entire file into the Supabase SQL Editor and click Run.
-- (Dashboard -> SQL Editor -> New query.) Equivalent to applying every file
-- in supabase/migrations/ in order. Safe to run once on a fresh project.

-- Nobody may use a table until it says so (grant), as on any new Supabase
-- project. Its rules (policies) then say which rows.
alter default privileges in schema public revoke all on tables from authenticated, service_role;

-- ========== 1. PROFILES ==========
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text,
  avatar_url text,
  updated_at timestamptz not null default now()
);
alter table public.profiles enable row level security;
-- (Who may see a profile is at the end of the rooms section, which it needs.)
create policy "Users can update own profile"
on public.profiles for update to authenticated
using ( (select auth.uid()) = id )
with check ( (select auth.uid()) = id );
grant select, update on public.profiles to authenticated;
-- Someone signing up by a room's link brings it along: the email that confirms
-- an address is often opened in another browser, which knows nothing of the
-- link. So the room's invite is there wherever they log in.
create function public.handle_new_user()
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
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

-- ========== 2. ROOMS ==========
create table public.rooms (
  id uuid primary key default gen_random_uuid(),
  -- It shows on the page of whoever is invited, who may never have heard of the owner.
  name text not null constraint rooms_name_length check ( char_length(name) <= 100 ),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);
create table public.room_members (
  room_id uuid not null references public.rooms(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null default 'member' check (role in ('owner','member')),
  joined_at timestamptz not null default now(),
  primary key (room_id, user_id)
);
create index room_members_user_id_idx on public.room_members (user_id);
create table public.room_invites (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.rooms(id) on delete cascade,
  email text not null,
  invited_by uuid not null default auth.uid() references auth.users(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending','accepted','declined')),
  created_at timestamptz not null default now(),
  unique (room_id, email)
);
create index room_invites_email_idx on public.room_invites (lower(email));

-- membership helper functions (SECURITY DEFINER, no RLS recursion)
create or replace function public.is_room_member(p_room uuid)
returns boolean language sql security definer stable set search_path = '' as $$
  select exists (select 1 from public.room_members m
                 where m.room_id = p_room and m.user_id = (select auth.uid()));
$$;
create or replace function public.is_room_owner(p_room uuid)
returns boolean language sql security definer stable set search_path = '' as $$
  select exists (select 1 from public.rooms r
                 where r.id = p_room and r.owner_id = (select auth.uid()));
$$;
-- auto-add owner as member
create or replace function public.handle_new_room()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.room_members (room_id, user_id, role)
  values (new.id, new.owner_id, 'owner');
  return new;
end; $$;
create trigger on_room_created after insert on public.rooms
  for each row execute procedure public.handle_new_room();

-- accept invite. Someone signed in without an e-mail address passed this check,
-- because comparing with null is neither true nor false: hence "is distinct from".
create or replace function public.accept_room_invite(p_invite uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v_room uuid; v_email text;
begin
  select room_id, email into v_room, v_email
  from public.room_invites where id = p_invite and status = 'pending' for update;
  if v_room is null then raise exception 'invite not found or already handled'; end if;
  if lower(v_email) is distinct from lower((select auth.email())) then raise exception 'invite is not for you'; end if;
  insert into public.room_members (room_id, user_id, role)
  values (v_room, (select auth.uid()), 'member')
  on conflict (room_id, user_id) do nothing;
  update public.room_invites set status = 'accepted' where id = p_invite;
end; $$;

-- The invites waiting for you, with the room's name and who they're from: the
-- invited aren't in the room yet, so they can't read either themselves.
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

-- Invites someone, or invites them again: an invite that was declined, or
-- accepted by someone who has left since, is opened again. That used to fail
-- every time, because a policy only lets the person invited change an invite.
-- Says 'member' if they're in the room already, and 'invited' otherwise.
create or replace function public.invite_to_room(p_room uuid, p_email text)
returns text language plpgsql security definer set search_path = '' as $$
declare v_email text := lower(btrim(coalesce(p_email, '')));
begin
  if not public.is_room_owner(p_room) then
    raise exception 'only the owner of a room can invite to it' using errcode = '42501';
  end if;
  if length(v_email) > 254 or v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    raise exception 'not an e-mail address' using errcode = '22023';
  end if;
  if exists (
    select 1 from public.room_members m join auth.users u on u.id = m.user_id
    where m.room_id = p_room and lower(u.email) = v_email
  ) then
    return 'member';
  end if;
  insert into public.room_invites (room_id, email, invited_by)
  values (p_room, v_email, (select auth.uid()))
  on conflict (room_id, email) do update
    set status = 'pending', invited_by = excluded.invited_by, created_at = now();
  return 'invited';
end; $$;

-- An invite stays the one it was: it could be moved to another room, whose owner
-- could then never invite you.
create or replace function public.keep_invite_target()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.room_id is distinct from old.room_id or new.email is distinct from old.email then
    raise exception 'an invite can''t be moved to another room or person';
  end if;
  return new;
end; $$;
create trigger on_invite_updated before update on public.room_invites
  for each row execute procedure public.keep_invite_target();

alter table public.rooms enable row level security;
create policy "rooms select" on public.rooms for select to authenticated using ( public.is_room_member(id) or owner_id = (select auth.uid()) );
create policy "rooms insert" on public.rooms for insert to authenticated with check ( owner_id = (select auth.uid()) );
create policy "rooms update" on public.rooms for update to authenticated using ( public.is_room_owner(id) ) with check ( owner_id = (select auth.uid()) );
create policy "rooms delete" on public.rooms for delete to authenticated using ( public.is_room_owner(id) );
grant select, insert, update, delete on public.rooms to authenticated;

alter table public.room_members enable row level security;
create policy "members select" on public.room_members for select to authenticated using ( public.is_room_member(room_id) );
-- No policy to add a member: only handle_new_room and accept_room_invite do, so
-- nobody is put in a room without saying yes.
create policy "members delete" on public.room_members for delete to authenticated using ( public.is_room_owner(room_id) or user_id = (select auth.uid()) );
grant select, delete on public.room_members to authenticated;

alter table public.room_invites enable row level security;
-- An invite has somebody's e-mail address in it, so it's between the two of them.
create policy "invites select" on public.room_invites for select to authenticated using ( public.is_room_owner(room_id) or lower(email) = lower((select auth.email())) );
create policy "invites insert" on public.room_invites for insert to authenticated with check ( public.is_room_owner(room_id) and invited_by = (select auth.uid()) and status = 'pending' );
create policy "invites update" on public.room_invites for update to authenticated using ( lower(email) = lower((select auth.email())) and status = 'pending' ) with check ( lower(email) = lower((select auth.email())) and status = 'declined' );
create policy "invites delete" on public.room_invites for delete to authenticated using ( public.is_room_owner(room_id) );
grant select, insert, update, delete on public.room_invites to authenticated;

-- A room's link. Whoever has it can join, for a week from when it was last
-- sent. It's the owner's to make and to stop, like every other invite.
create table public.room_links (
  room_id uuid primary key references public.rooms(id) on delete cascade,
  token uuid not null unique default gen_random_uuid(),
  expires_at timestamptz not null default now() + interval '7 days'
);
alter table public.room_links enable row level security;
create policy "links select" on public.room_links for select to authenticated using ( public.is_room_owner(room_id) );
create policy "links delete" on public.room_links for delete to authenticated using ( public.is_room_owner(room_id) );
grant select, delete on public.room_links to authenticated;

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
  -- That waits for someone who is just being taken out, which ends the link.
  if not exists (select from public.room_links l where l.token = p_token) then
    raise exception 'this link no longer works';
  end if;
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

-- Names are shown to the people you share a room with, and to nobody else.
create or replace function public.shares_room_with(p_user uuid)
returns boolean language sql security definer stable set search_path = '' as $$
  select exists (
    select 1
    from public.room_members mine
    join public.room_members theirs on theirs.room_id = mine.room_id
    where mine.user_id = (select auth.uid()) and theirs.user_id = p_user);
$$;
create policy "Profiles are viewable by people in the same room"
  on public.profiles for select to authenticated
  using ( id = (select auth.uid()) or public.shares_room_with(id) );

-- ========== 3. RECIPES / INGREDIENTS / STEPS / TAGS ==========
create table public.recipes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  title text not null,
  description text,
  image_path text,
  servings int not null default 1 check (servings > 0),
  prep_minutes int,
  cook_minutes int,
  difficulty text check (difficulty in ('easy','medium','hard')),
  source_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  room_id uuid references public.rooms(id) on delete cascade,
  -- What kind of dish it is, once someone has picked one. Until then it's null,
  -- and the app tells from the name and ingredients (src/lib/recipe/guess-category.ts).
  category text check ( category in ('meat', 'seafood', 'egg', 'vegetable', 'soup', 'staple', 'dessert', 'drink', 'sauce', 'other') )
);
create index recipes_user_id_idx on public.recipes (user_id);
create index recipes_room_id_idx on public.recipes (room_id);
create or replace function public.can_access_recipe(p_recipe uuid)
returns boolean language sql security definer stable set search_path = '' as $$
  select exists (
    select 1 from public.recipes r
    where r.id = p_recipe
      and ( (r.room_id is null and r.user_id = (select auth.uid()))
            or (r.room_id is not null and public.is_room_member(r.room_id)) ));
$$;
alter table public.recipes enable row level security;
create policy "recipes select" on public.recipes for select to authenticated
  using ( (room_id is null and user_id = (select auth.uid())) or (room_id is not null and public.is_room_member(room_id)) );
create policy "recipes insert" on public.recipes for insert to authenticated
  with check ( user_id = (select auth.uid()) and (room_id is null or public.is_room_member(room_id)) );
create policy "recipes update" on public.recipes for update to authenticated
  using ( (room_id is null and user_id = (select auth.uid())) or (room_id is not null and public.is_room_member(room_id)) )
  with check ( (room_id is null and user_id = (select auth.uid())) or (room_id is not null and public.is_room_member(room_id)) );
create policy "recipes delete" on public.recipes for delete to authenticated
  using ( (room_id is null and user_id = (select auth.uid())) or (room_id is not null and public.is_room_member(room_id)) );
grant select, insert, update, delete on public.recipes to authenticated;

-- Recipe name must be unique within a collection (room, or a user's personal
-- list); the same name may exist in different collections. See migration
-- 20260630170000_recipe_unique_title.sql.
create unique index if not exists recipes_unique_room_title
  on public.recipes (room_id, lower(btrim(title))) where room_id is not null;
create unique index if not exists recipes_unique_personal_title
  on public.recipes (user_id, lower(btrim(title))) where room_id is null;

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

create table public.ingredients (
  id uuid primary key default gen_random_uuid(),
  recipe_id uuid not null references public.recipes(id) on delete cascade,
  name text not null,
  quantity numeric,
  unit text,
  category text not null default 'Other',
  position int not null default 0
);
create index ingredients_recipe_id_idx on public.ingredients (recipe_id);
alter table public.ingredients enable row level security;
create policy "ingredients select" on public.ingredients for select to authenticated using ( public.can_access_recipe(recipe_id) );
create policy "ingredients insert" on public.ingredients for insert to authenticated with check ( public.can_access_recipe(recipe_id) );
create policy "ingredients update" on public.ingredients for update to authenticated using ( public.can_access_recipe(recipe_id) ) with check ( public.can_access_recipe(recipe_id) );
create policy "ingredients delete" on public.ingredients for delete to authenticated using ( public.can_access_recipe(recipe_id) );
grant select, insert, update, delete on public.ingredients to authenticated;

create table public.steps (
  id uuid primary key default gen_random_uuid(),
  recipe_id uuid not null references public.recipes(id) on delete cascade,
  step_number int not null,
  text text not null,
  image_path text
);
create index steps_recipe_id_idx on public.steps (recipe_id);
alter table public.steps enable row level security;
create policy "steps select" on public.steps for select to authenticated using ( public.can_access_recipe(recipe_id) );
create policy "steps insert" on public.steps for insert to authenticated with check ( public.can_access_recipe(recipe_id) );
create policy "steps update" on public.steps for update to authenticated using ( public.can_access_recipe(recipe_id) ) with check ( public.can_access_recipe(recipe_id) );
create policy "steps delete" on public.steps for delete to authenticated using ( public.can_access_recipe(recipe_id) );
grant select, insert, update, delete on public.steps to authenticated;

create table public.tags (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null,
  unique (user_id, name)
);
create index tags_user_id_idx on public.tags (user_id);
alter table public.tags enable row level security;
create policy "select own tags" on public.tags for select to authenticated
  using ( (select auth.uid()) = user_id );
create policy "insert own tags" on public.tags for insert to authenticated
  with check ( (select auth.uid()) = user_id );
create policy "delete own tags" on public.tags for delete to authenticated
  using ( (select auth.uid()) = user_id );

create table public.recipe_tags (
  recipe_id uuid not null references public.recipes(id) on delete cascade,
  tag_id uuid not null references public.tags(id) on delete cascade,
  primary key (recipe_id, tag_id)
);
alter table public.recipe_tags enable row level security;
create policy "select own recipe_tags" on public.recipe_tags for select to authenticated
  using ( exists (select 1 from public.recipes r where r.id = recipe_id and r.user_id = (select auth.uid())) );
create policy "insert own recipe_tags" on public.recipe_tags for insert to authenticated
  with check ( exists (select 1 from public.recipes r where r.id = recipe_id and r.user_id = (select auth.uid())) );
create policy "delete own recipe_tags" on public.recipe_tags for delete to authenticated
  using ( exists (select 1 from public.recipes r where r.id = recipe_id and r.user_id = (select auth.uid())) );
-- The app has no tags, so nobody has any use for the two tables.
revoke all on public.tags, public.recipe_tags from authenticated;

-- ========== 4. SHOPPING LIST ==========
create table public.shopping_list_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null,
  total_quantity numeric,
  unit text,
  category text not null default 'Other',
  checked boolean not null default false,
  source_recipe_ids uuid[] not null default '{}',
  is_food boolean not null default true,
  created_at timestamptz not null default now(),
  room_id uuid references public.rooms(id) on delete cascade
);
create index shopping_list_items_user_id_idx on public.shopping_list_items (user_id);
create index shopping_list_items_room_id_idx on public.shopping_list_items (room_id);
alter table public.shopping_list_items enable row level security;
create policy "list select" on public.shopping_list_items for select to authenticated
  using ( (room_id is null and user_id = (select auth.uid())) or (room_id is not null and public.is_room_member(room_id)) );
create policy "list insert" on public.shopping_list_items for insert to authenticated
  with check ( user_id = (select auth.uid()) and (room_id is null or public.is_room_member(room_id)) );
create policy "list update" on public.shopping_list_items for update to authenticated
  using ( (room_id is null and user_id = (select auth.uid())) or (room_id is not null and public.is_room_member(room_id)) )
  with check ( (room_id is null and user_id = (select auth.uid())) or (room_id is not null and public.is_room_member(room_id)) );
create policy "list delete" on public.shopping_list_items for delete to authenticated
  using ( (room_id is null and user_id = (select auth.uid())) or (room_id is not null and public.is_room_member(room_id)) );
grant select, insert, update, delete on public.shopping_list_items to authenticated;

-- ========== 4b. PANTRY (ingredients the user currently has) ==========
create table public.pantry_items (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null,
  amount text,
  created_at timestamptz not null default now(),
  primary key (user_id, name)
);
alter table public.pantry_items enable row level security;
create policy "pantry select" on public.pantry_items for select to authenticated using ( user_id = (select auth.uid()) );
create policy "pantry insert" on public.pantry_items for insert to authenticated with check ( user_id = (select auth.uid()) );
create policy "pantry update" on public.pantry_items for update to authenticated using ( user_id = (select auth.uid()) ) with check ( user_id = (select auth.uid()) );
create policy "pantry delete" on public.pantry_items for delete to authenticated using ( user_id = (select auth.uid()) );
grant select, insert, update, delete on public.pantry_items to authenticated;
-- And what a room's members have, shared by all of them.
create table public.room_pantry_items (
  room_id uuid not null references public.rooms(id) on delete cascade,
  name text not null,
  amount text,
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
grant select, insert, update, delete on public.room_pantry_items to authenticated;

-- ========== 4c. MEAL PLANNER ==========
-- Folds in 20260630190000_meal_plan.sql + 20260806120000_meal_plan_note.sql
-- + 20261006120000_meal_plan_eaten.sql.
-- Written idempotently on purpose: this section was missing from earlier copies
-- of setup_all.sql, so databases created with those need to re-run the file (or
-- just this block) to get the planner working — "add a recipe to the plan" fails
-- outright without it.
create table if not exists public.meal_plan_entries (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users(id) on delete cascade,
  room_id    uuid references public.rooms(id) on delete cascade,   -- null = personal
  recipe_id  uuid not null references public.recipes(id) on delete cascade,
  plan_date  date not null,
  meal_slot  text not null check (meal_slot in ('breakfast','lunch','dinner')),
  servings   int  not null check (servings > 0),
  created_at timestamptz not null default now()
);
-- A free-text reminder per planned meal ("double the chilli"). Null = no note.
alter table public.meal_plan_entries
  add column if not exists note text;
-- When a planned meal was ticked as eaten. It stays on the plan, shown as
-- eaten, but is left out of the week's shopping. Null = not eaten yet.
alter table public.meal_plan_entries
  add column if not exists eaten_at timestamptz;
create index if not exists meal_plan_entries_scope_date_idx on public.meal_plan_entries (room_id, plan_date);
create index if not exists meal_plan_entries_recipe_id_idx on public.meal_plan_entries (recipe_id);

alter table public.meal_plan_entries enable row level security;
drop policy if exists "plan select" on public.meal_plan_entries;
create policy "plan select" on public.meal_plan_entries for select to authenticated
  using ( (room_id is null and user_id = (select auth.uid()))
          or (room_id is not null and public.is_room_member(room_id)) );
drop policy if exists "plan insert" on public.meal_plan_entries;
create policy "plan insert" on public.meal_plan_entries for insert to authenticated
  with check ( user_id = (select auth.uid()) and (room_id is null or public.is_room_member(room_id))
               and public.can_access_recipe(recipe_id) );
drop policy if exists "plan update" on public.meal_plan_entries;
create policy "plan update" on public.meal_plan_entries for update to authenticated
  using ( (room_id is null and user_id = (select auth.uid()))
          or (room_id is not null and public.is_room_member(room_id)) )
  with check ( (room_id is null and user_id = (select auth.uid()))
               or (room_id is not null and public.is_room_member(room_id)) );
drop policy if exists "plan delete" on public.meal_plan_entries;
create policy "plan delete" on public.meal_plan_entries for delete to authenticated
  using ( (room_id is null and user_id = (select auth.uid()))
          or (room_id is not null and public.is_room_member(room_id)) );
grant select, insert, update, delete on public.meal_plan_entries to authenticated;

-- ========== 5. IMAGE STORAGE ==========
-- SETUP.md's "Image upload fails" fix points people back at this section, so it
-- is written to survive a re-run on a database that already has some of it:
-- every policy is dropped first. Without that, the second run died on
-- 42710 "policy already exists" and the SQL editor rolled the whole script back,
-- which made the documented repair look like it did nothing.
--
-- The bucket's limits are enforced by Storage no matter how the upload is
-- issued. src/components/image-upload.tsx mirrors them so a rejection can say
-- which one was hit; change them here and there together.
insert into storage.buckets (id, name, public, allowed_mime_types, file_size_limit)
values ('recipe-images', 'recipe-images', true, array['image/jpeg', 'image/png', 'image/webp'], 5242880)
on conflict (id) do nothing;
-- Re-apply the guards if the bucket already existed (fresh-project inserts above
-- skip on conflict); keeps this aggregate equivalent to the migration.
update storage.buckets
set allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp'], file_size_limit = 5242880
where id = 'recipe-images';
-- The bucket is public, so a photo shows from its address without any policy.
-- This one is for listing them, and lets you list your own only.
drop policy if exists "Anyone can read recipe images" on storage.objects;
drop policy if exists "Users read own files" on storage.objects;
create policy "Users read own files"
on storage.objects for select to authenticated
using ( bucket_id = 'recipe-images' and (storage.foldername(name))[1] = (select auth.uid())::text );
drop policy if exists "Users upload to own folder" on storage.objects;
create policy "Users upload to own folder"
on storage.objects for insert to authenticated
with check ( bucket_id = 'recipe-images' and (storage.foldername(name))[1] = (select auth.uid())::text );
drop policy if exists "Users update own files" on storage.objects;
create policy "Users update own files"
on storage.objects for update to authenticated
using ( bucket_id = 'recipe-images' and (storage.foldername(name))[1] = (select auth.uid())::text );
drop policy if exists "Users delete own files" on storage.objects;
create policy "Users delete own files"
on storage.objects for delete to authenticated
using ( bucket_id = 'recipe-images' and (storage.foldername(name))[1] = (select auth.uid())::text );

-- Photos no recipe shows any more. A recipe and its steps only say which photo
-- is theirs: the photo itself is a file in Storage, and stays there when they
-- go, open to whoever still has its address. So the server takes it out after
-- them (src/lib/data/photos.ts), as files only go through Storage itself, and
-- asks here which ones may go:
--   * of p_left, the photos of a recipe just deleted or changed, those that
--     nothing uses any more
--   * and whatever nothing uses a week after it was uploaded: photos whose
--     recipe was never saved, and any that were missed before
-- Compared by the file's own name, which is never given twice, so that a photo
-- in use counts as that however its place is written.
create or replace function public.unused_photos(p_left text[])
returns setof text language plpgsql stable security definer set search_path = '' as $$
begin
  -- To someone who can't see every recipe, photos in use would look unused.
  if row_security_active('public.recipes') or row_security_active('public.steps') then
    raise exception 'unused_photos() has to be owned by a role that sees every recipe';
  end if;
  return query
  with used as (
    select regexp_replace(r.image_path, '^.*/', '') as file from public.recipes r where r.image_path is not null
    union
    select regexp_replace(s.image_path, '^.*/', '') from public.steps s where s.image_path is not null
  )
  select o.name
  from storage.objects o
  where o.bucket_id = 'recipe-images'
    and (o.name = any(p_left)
      -- Named the way the app names them, so nothing put there by hand goes.
      or (o.created_at < now() - interval '7 days' and o.name ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}\.[A-Za-z0-9]+$'))
    and not exists (select from used where used.file = regexp_replace(o.name, '^.*/', ''))
  order by o.name = any(p_left) desc, o.created_at
  limit 100;
end; $$;

-- For the server alone: it tells of everyone's photos.
revoke execute on function public.unused_photos(text[]) from public, anon, authenticated;
grant execute on function public.unused_photos(text[]) to service_role;

-- ============ shareable recipe read (share-by-link) ============
-- See migration 20260630160000_share_recipe.sql. Read-only importable content
-- for any recipe id; SECURITY DEFINER bypasses RLS for the share-by-link path.
create or replace function public.get_shareable_recipe(rid uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'title', r.title,
    'description', r.description,
    'servings', r.servings,
    'prep_minutes', r.prep_minutes,
    'cook_minutes', r.cook_minutes,
    'source_url', r.source_url,
    'ingredients', coalesce(
      (select jsonb_agg(jsonb_build_object('name', i.name, 'quantity', i.quantity, 'unit', i.unit) order by i.position)
       from public.ingredients i where i.recipe_id = r.id), '[]'::jsonb),
    'steps', coalesce(
      (select jsonb_agg(s.text order by s.step_number)
       from public.steps s where s.recipe_id = r.id), '[]'::jsonb)
  )
  from public.recipes r
  where r.id = rid;
$$;

grant execute on function public.get_shareable_recipe(uuid) to authenticated;

-- ========== 6. LIVE PAGES ==========
-- An open page follows what others change in its room, and one's own plan and
-- shopping list what one changes on another device. The database itself tells
-- them, on a channel of their own for each room, and for each person ("plan:"),
-- that something has changed. Not what: the page asks the server for itself
-- again, which knows who may see what.

-- Who may listen: a room's members to the room's channel, and everyone to their
-- own. Supabase asks as they join it, and again now and then.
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
create function public.tell_open_pages()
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
    ('shopping_list_items', 'coalesce(''room:'' || room_id, ''plan:'' || user_id)'),
    ('room_pantry_items',   '''room:'' || room_id'),
    ('meal_plan_entries',   'coalesce(''room:'' || room_id, ''plan:'' || user_id)')
  ) as t(table_name, channel) loop
    execute format('create trigger tell_open_pages_insert after insert on public.%I referencing new table as new_rows
      for each statement execute function public.tell_open_pages(%L)', told.table_name, told.channel);
    execute format('create trigger tell_open_pages_update after update on public.%I referencing old table as old_rows new table as new_rows
      for each statement execute function public.tell_open_pages(%L)', told.table_name, told.channel);
    execute format('create trigger tell_open_pages_delete after delete on public.%I referencing old table as old_rows
      for each statement execute function public.tell_open_pages(%L)', told.table_name, told.channel);
  end loop;
end $$;

-- ========== 7. WEEK-START PREFERENCE ==========
alter table public.profiles
  add column if not exists week_starts_on smallint not null default 1
  check (week_starts_on between 0 and 6);

-- ========== 8. PUSH NOTIFICATIONS ==========
-- A phone (or browser) that has turned notifications on keeps its push
-- subscription here: the push service's address for it, and the keys its
-- messages are encrypted with. When someone changes a room's meal plan or
-- shopping list, the server tells the other members' phones.
--
-- Only the server saves them, with the service role key (which bypasses RLS),
-- after checking the address is a real push service's: the server sends to
-- whatever address is saved. Each user can see and delete their own. Telling
-- the other members needs their subscriptions too, which the server reads the
-- same way, so no member can read another member's.
create table public.push_subscriptions (
  endpoint text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  p256dh text not null,
  auth text not null,
  -- The language this phone's notifications are written in.
  locale text not null default 'en' check (locale in ('en', 'zh')),
  created_at timestamptz not null default now(),
  invited_at timestamptz -- when it was last told of an invite
);
create index push_subscriptions_user_id_idx on public.push_subscriptions (user_id);

alter table public.push_subscriptions enable row level security;
create policy "push subscriptions select" on public.push_subscriptions for select to authenticated
  using ( user_id = (select auth.uid()) );
create policy "push subscriptions delete" on public.push_subscriptions for delete to authenticated
  using ( user_id = (select auth.uid()) );
grant select, delete on public.push_subscriptions to authenticated;
grant select, insert, update, delete on public.push_subscriptions to service_role;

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
create trigger keep_newest_phones after insert or update of user_id on public.push_subscriptions
  for each row execute function public.keep_newest_phones();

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

-- When each member last set off each kind of notice in each room, so a run of
-- changes (ten items added one by one) buzzes the others' phones once, not ten
-- times. Only the server uses it, with the service role key: RLS is on and no
-- policy lets anyone else in.
create table public.push_notices (
  room_id uuid not null references public.rooms(id) on delete cascade,
  actor_id uuid not null references auth.users(id) on delete cascade,
  kind text not null,
  sent_at timestamptz not null default now(),
  primary key (room_id, actor_id, kind)
);
alter table public.push_notices enable row level security;
grant select, insert, update, delete on public.push_notices to service_role;

-- ========== 9. SAVES THAT ARE ALL OR NOTHING ==========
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
-- Leaving image_path or category out of p_recipe keeps the one the recipe has.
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

-- ============ finishing a shop ============
-- Files the food that was bought under the room's ingredients, or without a room
-- your own, and takes the ticked items off the list: those given, so one ticked
-- since isn't lost. Answers how many came off.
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

-- ========== 10. HOW LONG A TEXT CAN BE, AND HOW BIG AN AMOUNT ==========
-- What one member puts in a room, everyone in it opens. A name of many
-- megabytes, or an amount without end ('Infinity' is one the database takes),
-- would keep the page it's on from opening, also for whoever wants to take it
-- off. These are far past what the app itself takes. (Someone's own name, which
-- comes with them as they sign up, is cut to fit in section 1.)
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
    ('room_pantry_items', 'name', 2000),
    ('room_pantry_items', 'amount', 1000),
    ('meal_plan_entries', 'note', 2000)
  ) as t(table_name, column_name, longest) loop
    execute format('alter table public.%I add constraint %I check ( char_length(%I) <= %s )',
      one.table_name, one.table_name || '_' || one.column_name || '_length', one.column_name, one.longest);
  end loop;
end $$;
alter table public.ingredients add constraint ingredients_quantity_size
  check ( quantity between -1e12 and 1e12 );
alter table public.shopping_list_items add constraint shopping_list_items_total_quantity_size
  check ( total_quantity between -1e12 and 1e12 );
alter table public.shopping_list_items add constraint shopping_list_items_source_recipe_ids_length
  check ( cardinality(source_recipe_ids) <= 1000 );

-- ========== 11. IMPORTS A MINUTE ==========
-- To import a recipe the server fetches a page of somebody's choosing, so each
-- person has ten a minute. Counted here, as the app runs on several servers at
-- once, and each only knows of those that come to it.
create table public.import_turns (
  user_id uuid primary key references auth.users(id) on delete cascade,
  since timestamptz not null default now(),
  taken int not null default 1
);
-- No policy: only the function below gets to it.
alter table public.import_turns enable row level security;
revoke all on public.import_turns from authenticated;

-- Takes one of them, and says how many seconds to wait first: 0 for none.
create function public.take_import_turn()
returns int language sql security definer set search_path = '' as $$
  insert into public.import_turns as t (user_id) values ((select auth.uid()))
  on conflict (user_id) do update set
    taken = case when t.since > now() - interval '1 minute' then t.taken + 1 else 1 end,
    since = case when t.since > now() - interval '1 minute' then t.since else now() end
  returning case when taken > 10 then ceil(extract(epoch from since + interval '1 minute' - now()))::int else 0 end;
$$;

-- ========== 12. VISITORS WITHOUT AN ACCOUNT ==========
-- They have no business in the database: every page but the login asks you to
-- sign in. The key they'd use is in every page's code, though, and with it they
-- could call these functions (one returns a whole recipe, given its id) and
-- listen for rows being deleted. The same goes for tables and functions added
-- later, unless they say otherwise.
revoke all on all tables in schema public from anon;
revoke all on all sequences in schema public from anon;
revoke execute on all functions in schema public from public, anon;
alter default privileges in schema public revoke all on tables from anon;
alter default privileges in schema public revoke all on sequences from anon;
alter default privileges in schema public revoke execute on functions from anon;
alter default privileges revoke execute on functions from public;
grant execute on function
  public.is_room_member(uuid), public.is_room_owner(uuid), public.can_access_recipe(uuid),
  public.shares_room_with(uuid), public.accept_room_invite(uuid), public.invite_to_room(uuid, text),
  public.my_pending_invites(), public.room_link(uuid), public.room_of_link(uuid), public.join_by_link(uuid),
  public.get_shareable_recipe(uuid),
  public.save_recipe(uuid, jsonb, jsonb, jsonb, timestamptz), public.add_to_shopping_list(uuid, jsonb),
  public.complete_shopping(uuid[], text[], uuid)
  to authenticated, service_role;
grant execute on function public.take_import_turn() to authenticated;
-- These only ever run from their triggers, which don't ask who may call them.
revoke execute on function
  public.handle_new_user(), public.handle_new_room(), public.keep_invite_target(), public.keep_newest_phones(),
  public.end_room_link()
  from authenticated;

-- ========== 13. WHAT'S ADDED LATER ==========
-- It's shut until it says who it's for, on every database: where that's left to
-- Supabase, some would hide a grant forgotten that others stop the app for.
alter default privileges in schema public revoke all on sequences from authenticated, service_role;
alter default privileges in schema public revoke execute on functions from authenticated, service_role;
