begin;

-- Store half-star units: 1 = 0.5 stars, 10 = 5 stars.
-- Existing text-only reviews remain unrated.
alter table public.restaurant_reviews
  add column rating_steps smallint check (rating_steps between 1 and 10);

grant insert (rating_steps), update (rating_steps)
  on public.restaurant_reviews to authenticated;

commit;
