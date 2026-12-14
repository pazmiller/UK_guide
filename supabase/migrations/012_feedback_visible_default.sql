begin;

alter table public.card_feedback alter column visible set default true;

create or replace function public.save_member_feedback(target uuid, stars int, note text, tags text[])
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform 1 from public.member_profiles p where p.card_id = target and p.listed
    and p.handle is not null and p.id <> auth.uid() for share;
  if not found then raise exception 'Card unavailable'; end if;
  if cardinality(tags) > 5 or cardinality(tags) <> (
    select count(distinct t) from unnest(tags) t
    where length(t) between 1 and 12 and t !~ '^[[:space:]]|[[:space:]]$|[[:cntrl:]]'
  ) then raise exception 'Invalid tags'; end if;
  -- Edits preserve the recipient's visibility choice.
  insert into public.card_feedback (card_id,author,stars,note,tags)
  values (target,auth.uid(),stars,note,tags)
  on conflict (card_id,author) do update set stars=excluded.stars, note=excluded.note,
    tags=excluded.tags, revision=gen_random_uuid(), updated_at=now();
end
$$;


commit;
