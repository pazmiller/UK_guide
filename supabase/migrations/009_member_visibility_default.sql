begin;
-- Existing members keep their previous visibility, including explicit opt-outs.
alter table public.member_profiles alter column listed set default true;
grant insert (listed) on public.member_profiles to authenticated;
commit;
