begin;

-- Admin-assigned snapshots of earlier editorial contributions, never public reviews.
create table public.member_review_history (
  author uuid not null references auth.users(id) on delete cascade,
  source_key text not null,
  title text not null,
  context text not null,
  href text not null check (href ~ '^/(universities|london|europa|othercities)/[a-z0-9-]+[?#]?[^[:space:]]*$'),
  body text not null,
  rating_steps smallint check (rating_steps between 1 and 10),
  primary key (author, source_key)
);
alter table public.member_review_history enable row level security;
revoke all on public.member_review_history from public, anon, authenticated;
grant select on public.member_review_history to authenticated;
create policy read_own_history on public.member_review_history for select to authenticated
  using (author = (select auth.uid()));

commit;
