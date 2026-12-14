begin;

create table public.member_fists (
  card_id uuid not null references public.member_profiles(card_id) on delete cascade,
  voter uuid not null references auth.users(id) on delete cascade,
  primary key (card_id, voter)
);
alter table public.member_fists enable row level security;
revoke all on public.member_fists from public, anon, authenticated;

-- No direct access to other profiles, storage paths or voter identities.
create or replace function public.member_directory(q text default '', city text default '', page_no int default 0, shuffle boolean default false)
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
      'fists', (select count(*) from public.member_fists l where l.card_id = p.card_id),
      'bumped', exists(select from public.member_fists l where l.card_id = p.card_id and l.voter = auth.uid()),
      'likes', (select count(*) from public.member_likes l where l.card_id = p.card_id),
      'liked', exists(select from public.member_likes l where l.card_id = p.card_id and l.voter = auth.uid())
    ) order by lower(p.handle), p.card_id) from selected s join public.member_profiles p using (card_id)), '[]')
  )
$$;

create function public.my_card_fists()
returns bigint language sql stable security definer set search_path = '' as $$
  select count(*) from public.member_fists l join public.member_profiles p using (card_id)
  where p.id = auth.uid()
$$;

create function public.set_member_fist(target uuid, bumped boolean)
returns bigint language plpgsql security definer set search_path = '' as $$
begin
  perform 1 from public.member_profiles p where p.card_id = target
    and p.id <> auth.uid() and p.listed and p.handle is not null for share;
  if not found then raise exception 'Card unavailable'; end if;
  if bumped then
    insert into public.member_fists values (target, auth.uid()) on conflict do nothing;
  else
    delete from public.member_fists where card_id = target and voter = auth.uid();
  end if;
  return (select count(*) from public.member_fists where card_id = target);
end
$$;

create table public.card_feedback (
  card_id uuid not null references public.member_profiles(card_id) on delete cascade,
  author uuid not null references auth.users(id) on delete cascade,
  revision uuid unique not null default gen_random_uuid(),
  stars int not null check (stars between 1 and 5),
  note text not null check (length(note) <= 300),
  tags text[] not null check (cardinality(tags) <= 5 and coalesce(array_ndims(tags),1) = 1),
  visible boolean not null default false,
  updated_at timestamptz not null default now(),
  primary key (card_id,author)
);
alter table public.card_feedback enable row level security;
revoke all on public.card_feedback from public, anon, authenticated;

-- Null target is the signed-in recipient's inbox, even for an unlisted card.
create function public.member_feedback(target uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', f.revision, 'mine', f.author = auth.uid(), 'visible', f.visible,
    'stars', f.stars, 'tags', f.tags, 'note', f.note
  ) order by f.updated_at desc), '[]')
  from public.card_feedback f join public.member_profiles p using (card_id)
  where (target is null and p.id = auth.uid())
     or (p.card_id = target and p.listed and p.handle is not null and p.id <> auth.uid()
         and (f.visible or f.author = auth.uid()))
$$;

create function public.save_member_feedback(target uuid, stars int, note text, tags text[])
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform 1 from public.member_profiles p where p.card_id = target and p.listed
    and p.handle is not null and p.id <> auth.uid() for share;
  if not found then raise exception 'Card unavailable'; end if;
  if cardinality(tags) > 5 or cardinality(tags) <> (
    select count(distinct t) from unnest(tags) t
    where length(t) between 1 and 12 and t !~ '^[[:space:]]|[[:space:]]$|[[:cntrl:]]'
  ) then raise exception 'Invalid tags'; end if;
  -- A stale approval must never publish a later edit.
  insert into public.card_feedback (card_id,author,stars,note,tags)
  values (target,auth.uid(),stars,note,tags)
  on conflict (card_id,author) do update set stars=excluded.stars, note=excluded.note,
    tags=excluded.tags, visible=false, revision=gen_random_uuid(), updated_at=now();
end
$$;

create function public.delete_member_feedback(review_id uuid)
returns boolean language sql security definer set search_path = '' as $$
  delete from public.card_feedback where revision=review_id and author=auth.uid() returning true
$$;

create function public.show_member_feedback(review_id uuid, display boolean)
returns boolean language sql security definer set search_path = '' as $$
  update public.card_feedback f set visible=display from public.member_profiles p
  where f.revision=review_id and f.card_id=p.card_id and p.id=auth.uid() returning true
$$;

revoke execute on function public.set_member_fist, public.my_card_fists, public.member_feedback,
  public.save_member_feedback, public.delete_member_feedback, public.show_member_feedback from public, anon;
grant execute on function public.set_member_fist, public.my_card_fists, public.member_feedback,
  public.save_member_feedback, public.delete_member_feedback, public.show_member_feedback to authenticated;
commit;
