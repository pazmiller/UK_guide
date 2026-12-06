begin;
create table public.restaurant_reviews (
  restaurant text not null check (length(restaurant) between 1 and 250),
  author uuid not null default auth.uid() references auth.users(id) on delete cascade,
  body text not null check (length(trim(body)) between 1 and 800 and length(body) <= 800),
  created_at timestamptz not null default now(),
  primary key (restaurant, author)
);
alter table public.restaurant_reviews enable row level security;
revoke all on public.restaurant_reviews from public, anon, authenticated;
grant select on public.restaurant_reviews to anon, authenticated;
grant insert (restaurant, body), update (body) on public.restaurant_reviews to authenticated;
create policy read_reviews on public.restaurant_reviews for select using (true);
create policy write_own on public.restaurant_reviews for insert to authenticated with check (author = (select auth.uid()));
create policy edit_own on public.restaurant_reviews for update to authenticated using (author = (select auth.uid())) with check (author = (select auth.uid()));
alter publication supabase_realtime add table public.restaurant_reviews;
commit;
