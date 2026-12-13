begin;
alter table public.member_profiles
  add column share_background boolean not null default false,
  add column share_art boolean not null default false,
  add column sync_card_images boolean not null default false;
grant insert (share_gender,share_seeking,share_background,share_art,sync_card_images,
  card_avatar,card_background,card_art,share_reviews),
  update (share_background,share_art,sync_card_images)
  on public.member_profiles to authenticated;
commit;
