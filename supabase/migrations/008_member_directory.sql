begin;

-- The card ID must not identify the author of a restaurant review.
alter table public.member_profiles
  add column card_id uuid not null unique default gen_random_uuid(),
  add column listed boolean not null default false,
  add column card_city text not null default '' check (length(card_city) <= 40),
  add column share_gender boolean not null default false,
  add column share_seeking boolean not null default false,
  add column share_reviews boolean not null default false,
  add column card_avatar text,
  add column card_background text,
  add column card_art text[] not null default '{}',
  add constraint card_images_check check (
    (card_avatar is null or (length(card_avatar) <= 32000 and card_avatar ~ '^data:image/webp;base64,[A-Za-z0-9+/=]+$'))
    and (card_background is null or (length(card_background) <= 120000 and card_background ~ '^data:image/webp;base64,[A-Za-z0-9+/=]+$'))
    and cardinality(card_art) <= 3 and coalesce(array_ndims(card_art),1) = 1
    and array_position(card_art, null) is null
    and (cardinality(card_art) = 0 or (array_lower(card_art,1) = 1
      and array_to_string(card_art, ',') ~ '^data:image/webp;base64,[A-Za-z0-9+/=]+(,data:image/webp;base64,[A-Za-z0-9+/=]+){0,2}$'
      and length(array_to_string(card_art, ',')) <= 360000))
  );

grant update (listed, card_city, share_gender, share_seeking, share_reviews,
  card_avatar, card_background, card_art) on public.member_profiles to authenticated;

create table public.member_likes (
  card_id uuid not null references public.member_profiles(card_id) on delete cascade,
  voter uuid not null references auth.users(id) on delete cascade,
  primary key (card_id, voter)
);
alter table public.member_likes enable row level security;
revoke all on public.member_likes from public, anon, authenticated;

-- No direct access to other profiles, storage paths or voter identities.
create function public.member_directory(q text default '', city text default '', page_no int default 0, shuffle boolean default false)
returns jsonb language sql stable security definer set search_path = '' as $$
  with visible as (
    select p.card_id, p.card_city, p.handle from public.member_profiles p
    where p.listed and p.handle is not null and p.id <> auth.uid()
  ), matches as (
    select * from visible v where (city = '' or v.card_city = city)
      and strpos(lower(v.handle), lower(ltrim(trim(q), '@'))) > 0
  ), selected as (
    select * from matches order by case when shuffle then random() end, lower(handle), card_id
    limit case when shuffle then 1 else 12 end offset greatest(page_no,0)::bigint * 12
  )
  select jsonb_build_object(
    'cities', coalesce((select jsonb_agg(distinct card_city order by card_city) from visible where card_city <> ''),'[]'),
    'total', (select count(*) from matches),
    'cards', coalesce((select jsonb_agg(jsonb_build_object(
      'id', p.card_id, 'handle', p.handle, 'city', p.card_city, 'avatar', p.card_avatar,
      'gender', case when p.share_gender then p.gender end,
      'seeking', case when p.share_seeking then p.seeking end,
      'likes', (select count(*) from public.member_likes l where l.card_id = p.card_id),
      'liked', exists(select from public.member_likes l where l.card_id = p.card_id and l.voter = auth.uid())
    ) order by lower(p.handle), p.card_id) from selected s join public.member_profiles p using (card_id)), '[]')
  )
$$;

create function public.member_card_detail(target uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('background', p.card_background, 'art', p.card_art,
    'reviews', case when p.share_reviews then (
      select jsonb_agg(r) from (
        select restaurant, body, rating_steps from public.restaurant_reviews
        where author = p.id order by created_at desc limit 10
      ) r
    ) end)
  from public.member_profiles p
  where p.card_id = target and p.listed and p.handle is not null and p.id <> auth.uid()
$$;

create function public.my_card_likes()
returns bigint language sql stable security definer set search_path = '' as $$
  select count(*) from public.member_likes l join public.member_profiles p using (card_id)
  where p.id = auth.uid()
$$;

create function public.set_member_like(target uuid, liked boolean)
returns bigint language plpgsql security definer set search_path = '' as $$
begin
  perform 1 from public.member_profiles p where p.card_id = target
    and p.id <> auth.uid() and p.listed and p.handle is not null for share;
  if not found then raise exception 'Card unavailable'; end if;
  if liked then
    insert into public.member_likes values (target, auth.uid()) on conflict do nothing;
  else
    delete from public.member_likes where card_id = target and voter = auth.uid();
  end if;
  return (select count(*) from public.member_likes where card_id = target);
end
$$;

revoke execute on function public.member_directory, public.member_card_detail,
  public.my_card_likes, public.set_member_like from public, anon;
grant execute on function public.member_directory, public.member_card_detail,
  public.my_card_likes, public.set_member_like to authenticated;
commit;
