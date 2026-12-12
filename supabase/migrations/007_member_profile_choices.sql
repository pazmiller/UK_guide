begin;

alter table public.member_profiles
  drop constraint member_profiles_gender_check,
  drop constraint member_profiles_seeking_check,
  drop constraint member_profiles_contact_kind_check,
  add constraint member_profiles_gender_check
    check (gender in ('male', 'female', 'nonbinary', 'femboi', 'protogen', 'other', 'private')),
  add constraint member_profiles_seeking_check
    check (seeking in ('yes', 'open', 'no', 'taken')),
  add constraint member_profiles_contact_kind_check
    check (contact_kind in ('wechat', 'qq', 'telegram', 'discord', 'email', 'other'));

commit;
