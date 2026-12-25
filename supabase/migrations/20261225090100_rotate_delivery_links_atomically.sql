begin;

create or replace function public.rotate_delivery_link(
  p_project_id uuid,
  p_token_hash text,
  p_token_ciphertext text,
  p_expires_at timestamptz
)
returns integer
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  replacement_id uuid;
  revoked_count integer;
begin
  if not exists (select 1 from public.projects where id = p_project_id) then
    raise exception 'Project not found';
  end if;

  insert into public.delivery_tokens (
    project_id,
    token_hash,
    token_ciphertext,
    expires_at,
    status,
    revoked_at
  )
  values (
    p_project_id,
    p_token_hash,
    p_token_ciphertext,
    p_expires_at,
    'revoked',
    now()
  )
  returning id into replacement_id;

  update public.delivery_tokens
     set status = 'revoked',
         revoked_at = now()
   where project_id = p_project_id
     and status = 'active';
  get diagnostics revoked_count = row_count;

  update public.delivery_tokens
     set status = 'active',
         revoked_at = null
   where id = replacement_id;

  return revoked_count;
end;
$$;

revoke all on function public.rotate_delivery_link(uuid, text, text, timestamptz) from public, anon, authenticated;
grant execute on function public.rotate_delivery_link(uuid, text, text, timestamptz) to service_role;

commit;
