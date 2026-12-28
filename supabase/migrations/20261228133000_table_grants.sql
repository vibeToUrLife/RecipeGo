-- Who may use which table, said outright. Supabase used to let the app in at
-- every new table by itself. Since 30 October 2026 it lets nobody in until a
-- migration says so, and none of those that made these tables did.
--
-- This only opens the door: which rows someone sees or changes is still up to
-- each table's rules. So everyone signed in gets what those rules speak of, and
-- no more than that where Supabase had given more.
revoke all on
  public.profiles, public.rooms, public.room_members, public.room_invites, public.room_links,
  public.recipes, public.ingredients, public.steps, public.shopping_list_items, public.pantry_items,
  public.room_pantry_items, public.meal_plan_entries, public.push_subscriptions, public.push_notices
  from authenticated;
grant select, insert, update, delete on
  public.rooms, public.room_invites, public.recipes, public.ingredients, public.steps,
  public.shopping_list_items, public.pantry_items, public.room_pantry_items, public.meal_plan_entries
  to authenticated;
grant select, update on public.profiles to authenticated;
grant select, delete on public.room_members, public.room_links, public.push_subscriptions to authenticated;

-- The server itself, for the notifications. The rest of what it does in nobody's
-- name goes through functions.
grant select, insert, update, delete on public.push_subscriptions, public.push_notices to service_role;

-- And what's made from now on is shut until it says who it's for, on every
-- database: where that's left to Supabase, some would hide a grant forgotten
-- that others stop the app for.
alter default privileges in schema public revoke all on tables from authenticated, service_role;
alter default privileges in schema public revoke all on sequences from authenticated, service_role;
alter default privileges in schema public revoke execute on functions from authenticated, service_role;
