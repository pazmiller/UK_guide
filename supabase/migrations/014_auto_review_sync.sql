begin;

-- Reserve a receipt before creating the private Issue. Existing client-entered
-- issue numbers are display-only and must never establish ownership.
revoke insert (issue_number, type, intent, name, city) on public.member_contributions from authenticated;
revoke insert on public.member_contributions from authenticated, anon, public;
alter table public.member_contributions
  add column receipt uuid not null default gen_random_uuid(),
  add column verified boolean not null default false,
  add column archived_revision integer,
  add column checked_at timestamptz,
  drop constraint member_contributions_pkey;
alter table public.member_contributions
  alter column issue_number drop not null,
  add primary key (receipt),
  add unique (author, issue_number);
create unique index member_verified_issue on public.member_contributions (issue_number) where verified;

alter table public.member_review_history
  drop constraint member_review_history_href_check,
  add constraint member_review_history_href_check check (
    href ~ '^/(universities|london|europa|othercities)/[a-z0-9-]+[?#]?[^[:space:]]*$'
    or href ~ '^/(guide|avoid)([?#][^[:space:]]*)?$'
    or href ~ '^https://github\.com/[a-zA-Z0-9_.-]+/[a-zA-Z0-9_.-]+/pull/[1-9][0-9]*$'
  ),
  add column image_paths text[] not null default '{}';

-- Only the server can finalize a verified receipt. The conditional update
-- serializes concurrent deliveries and rolls back if writing history fails.
create function public.archive_member_review(
  p_issue integer, p_revision integer, p_title text, p_city text,
  p_context text, p_href text, p_body text, p_rating smallint, p_images text[]
) returns boolean language plpgsql security invoker set search_path = '' as $$
declare owner_id uuid;
begin
  update public.member_contributions
    set archived_revision = p_revision, name = p_title, city = p_city
    where issue_number = p_issue and verified and coalesce(archived_revision, 0) < p_revision
    returning author into owner_id;
  if not found then return false; end if;
  insert into public.member_review_history(author, source_key, title, context, href, body, rating_steps, image_paths)
    values (owner_id, 'submission/' || p_issue, p_title, p_context, p_href, p_body, p_rating, p_images)
    on conflict (author, source_key) do update set title = excluded.title, context = excluded.context,
      href = excluded.href, body = excluded.body, rating_steps = excluded.rating_steps, image_paths = excluded.image_paths;
  return true;
end;
$$;
revoke all on function public.archive_member_review(integer,integer,text,text,text,text,text,smallint,text[]) from public, anon, authenticated;
grant execute on function public.archive_member_review(integer,integer,text,text,text,text,text,smallint,text[]) to service_role;
grant select, insert, update on public.member_contributions to service_role;
grant select, insert, update on public.member_review_history to service_role;
commit;
