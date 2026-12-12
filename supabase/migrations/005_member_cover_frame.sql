-- Read only the caller's own cover metadata, under the private bucket's RLS.
create or replace function public.member_cover_frame()
returns jsonb language sql stable security invoker set search_path = ''
as $$
  select coalesce(user_metadata -> 'frame', '{}'::jsonb)
  from storage.objects
  where bucket_id = 'member-art' and name = (select auth.uid())::text || '/image.webp'
$$;
revoke execute on function public.member_cover_frame() from public, anon;
grant execute on function public.member_cover_frame() to authenticated;
