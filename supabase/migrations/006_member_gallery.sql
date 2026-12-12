begin;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('member-backgrounds', 'member-backgrounds', false, 1500000, array['image/webp']);

-- 004 already grants the first artwork and avatar. Only add three exact paths.
create policy member_gallery_extra_slots on storage.objects for all to authenticated
  using (
    (bucket_id = 'member-art' and name in (
      (select auth.uid())::text || '/image-2.webp',
      (select auth.uid())::text || '/image-3.webp'
    )) or
    (bucket_id = 'member-backgrounds' and name = (select auth.uid())::text || '/image.webp')
  );

-- One lookup for all five slots, including older images without framing.
create function public.member_image_frames()
returns jsonb language sql stable security invoker set search_path = ''
as $$
  select coalesce(jsonb_object_agg(bucket_id || '/' || name,
    coalesce(user_metadata -> 'frame', '{}'::jsonb)), '{}'::jsonb)
  from storage.objects
  where bucket_id in ('member-art', 'member-avatars', 'member-backgrounds')
    and split_part(name, '/', 1) = (select auth.uid())::text
$$;
revoke execute on function public.member_image_frames() from public, anon;
grant execute on function public.member_image_frames() to authenticated;
commit;
