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
