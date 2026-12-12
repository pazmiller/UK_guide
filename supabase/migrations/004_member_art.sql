begin;

alter table public.member_profiles drop constraint member_profiles_handle_check;
alter table public.member_profiles add constraint member_profiles_handle_check
  check (handle collate "C" ~ '^[A-Za-z0-9_㐀-䶿一-鿿]{2,20}$');

-- Each private bucket has one fixed object name per account. Upsert replaces it.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('member-avatars', 'member-avatars', false, 100000, array['image/webp']),
  ('member-art', 'member-art', false, 800000, array['image/webp']);

create policy member_images_owner on storage.objects for all to authenticated
  using (
    bucket_id in ('member-avatars', 'member-art')
    and name = (select auth.uid())::text || '/image.webp'
  )
  with check (
    bucket_id in ('member-avatars', 'member-art')
    and name = (select auth.uid())::text || '/image.webp'
  );

commit;
