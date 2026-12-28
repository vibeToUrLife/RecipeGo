-- supabase/tests/table_access.test.sql
-- pgTAP: the app is let in at the tables it uses, and at those only. Which rows
-- is up to the rules (RLS) after that, and to the other tests.
--
-- Run with:  supabase test db
begin;
select plan(4);

-- A rule about something nobody may do at all is a grant forgotten.
select is_empty(
  $$ select p.tablename, c.cmd from pg_policies p
     cross join unnest(case p.cmd when 'ALL' then array['SELECT', 'INSERT', 'UPDATE', 'DELETE'] else array[p.cmd] end) as c(cmd)
     where p.schemaname = 'public' and p.tablename not in ('tags', 'recipe_tags') -- shut, see below
       and not has_table_privilege('authenticated', format('public.%I', p.tablename), c.cmd) $$,
  'someone signed in may do what the rules are about'
);
select is_empty(
  $$ select t, p from unnest(array['public.push_subscriptions', 'public.push_notices']) t, unnest(array['select', 'insert', 'update', 'delete']) p
     where not has_table_privilege('service_role', t, p) $$,
  'the server may use the tables for notifications'
);
select is_empty(
  $$ select t, p from unnest(array['public.tags', 'public.recipe_tags', 'public.push_notices', 'public.import_turns']) t,
       unnest(array['select', 'insert', 'update', 'delete']) p
     where has_table_privilege('authenticated', t, p) $$,
  'nobody signed in may use those that are for the server alone, or for nothing any more'
);

create table public.zz_made_later (id int);
create function public.zz_made_later() returns int language sql as 'select 1';
select is_empty(
  $$ select r from unnest(array['authenticated', 'service_role']) r
     where has_table_privilege(r, 'public.zz_made_later', 'select') or has_function_privilege(r, 'public.zz_made_later()', 'execute') $$,
  'a table or function made later is shut until it says who it''s for'
);

select * from finish();
rollback;
