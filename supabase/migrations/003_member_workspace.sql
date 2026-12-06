begin;

-- Private member profile. Only the owner can read or write it.
create table public.member_profiles (
  id uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  handle text check (handle ~ '^[A-Za-z0-9_]{3,20}$'),
  gender text check (gender in ('male', 'female', 'nonbinary', 'other', 'private')),
  seeking text check (seeking in ('yes', 'open', 'no')),
  contact_kind text check (contact_kind in ('wechat', 'qq', 'telegram', 'email', 'other')),
  contact text check (length(contact) <= 120)
);
create unique index member_profiles_handle_key on public.member_profiles (lower(handle));
alter table public.member_profiles enable row level security;
revoke all on public.member_profiles from public, anon, authenticated;
grant select on public.member_profiles to authenticated;
grant insert (handle, gender, seeking, contact_kind, contact),
  update (handle, gender, seeking, contact_kind, contact)
  on public.member_profiles to authenticated;
create policy read_own_profile on public.member_profiles for select to authenticated
  using (id = (select auth.uid()));
create policy create_own_profile on public.member_profiles for insert to authenticated
  with check (id = (select auth.uid()));
create policy edit_own_profile on public.member_profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

-- Contributions sent while signed in. The API records the GitHub issue number
-- with the member's own token, so rows stay private to their author.
create table public.member_contributions (
  author uuid not null default auth.uid() references auth.users(id) on delete cascade,
  issue_number integer not null check (issue_number > 0),
  type text not null check (length(type) between 1 and 20),
  intent text not null check (length(intent) between 1 and 20),
  name text not null check (length(name) between 1 and 120),
  city text not null default '' check (length(city) <= 100),
  created_at timestamptz not null default now(),
  primary key (author, issue_number)
);
alter table public.member_contributions enable row level security;
revoke all on public.member_contributions from public, anon, authenticated;
grant select on public.member_contributions to authenticated;
grant insert (issue_number, type, intent, name, city) on public.member_contributions to authenticated;
create policy read_own_contributions on public.member_contributions for select to authenticated
  using (author = (select auth.uid()));
create policy record_own_contributions on public.member_contributions for insert to authenticated
  with check (author = (select auth.uid()));

commit;
