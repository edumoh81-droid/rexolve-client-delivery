begin;

revoke update on table public.profiles from authenticated;
grant update (full_name) on table public.profiles to authenticated;

commit;
