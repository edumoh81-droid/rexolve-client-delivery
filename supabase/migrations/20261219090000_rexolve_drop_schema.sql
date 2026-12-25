-- Ordered application schema bootstrap adapted from the local Drizzle history.
-- It omits the public one-time administrator bootstrap and its fixed identity.
-- Apply only to a verified, empty application schema after review.
-- Supabase-managed schemas, roles, Auth/Storage tables, platform triggers,
-- Realtime objects, and platform policies are prerequisites, not recreated.
-- This baseline was applied manually to project krlfaalhziivqgmuvzxv on
-- 2026-12-24 and verified. Do not rerun it against that populated project.
-- It does not restore application data.

do $$
begin
  if exists (
    select 1
      from pg_class c
      join pg_namespace n on n.oid = c.relnamespace
     where n.nspname = 'public'
       and c.relname::text = any (array[
         'user_roles', 'profiles', 'admin_settings', 'projects', 'project_reference_seq',
         'project_activity', 'project_files', 'project_previews', 'delivery_tokens',
         'payments', 'download_logs', 'delivery_certificates'
       ])
       and c.relkind in ('r', 'p', 'S')
  ) or exists (
    select 1
      from pg_type t
      join pg_namespace n on n.oid = t.typnamespace
     where n.nspname = 'public'
       and t.typname::text = any (array[
         'app_role', 'project_status', 'payment_status', 'payment_tx_status',
         'file_category', 'token_status'
       ])
       and t.typtype = 'e'
  ) or exists (
    select 1
      from pg_proc p
      join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public'
       and p.proname::text = any (array[
         'has_role', 'projects_before_write', 'projects_after_write', 'confirm_payment'
       ])
  ) then
    raise exception 'Rexolve Drop application objects already exist; inspect the target before applying this migration';
  end if;

  if exists (
    select 1 from storage.buckets
     where (id = 'project-files' and (name <> 'project-files' or public))
        or (name = 'project-files' and id <> 'project-files')
  ) then
    raise exception 'A conflicting project-files Storage bucket exists; inspect the target before applying this migration';
  end if;
end $$;

create extension if not exists pgcrypto with schema extensions;
create extension if not exists "uuid-ossp" with schema extensions;

-- Private application bucket; Storage schemas and policies are Supabase-managed.
insert into storage.buckets (id, name, public)
values ('project-files', 'project-files', false)
on conflict (id) do nothing;

-- Source: drizzle/migrations/0000_rexolve_drop_core.sql
-- Roles
create type public.app_role as enum ('admin');
create type public.project_status as enum ('draft','ready','delivered','archived');
create type public.payment_status as enum ('unpaid','partial','paid');
create type public.payment_tx_status as enum ('initiated','successful','failed','cancelled');
create type public.file_category as enum ('source','documentation','other');
create type public.token_status as enum ('active','revoked');

create table public.user_roles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete cascade not null,
  role public.app_role not null,
  created_at timestamptz not null default now(),
  unique (user_id, role)
);
grant select on public.user_roles to authenticated;
grant all on public.user_roles to service_role;
alter table public.user_roles enable row level security;

create or replace function public.has_role(_user_id uuid, _role public.app_role)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.user_roles where user_id = _user_id and role = _role)
$$;
revoke execute on function public.has_role(uuid, public.app_role) from public, anon;
grant execute on function public.has_role(uuid, public.app_role) to authenticated, service_role;

create policy "Read own role or admin reads all" on public.user_roles for select to authenticated
  using (user_id = (select auth.uid()) or (select public.has_role((select auth.uid()), 'admin')));

-- Profiles
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null,
  full_name text,
  must_change_password boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
grant select, update on public.profiles to authenticated;
grant all on public.profiles to service_role;
alter table public.profiles enable row level security;
create policy "Read own profile or admin reads all" on public.profiles for select to authenticated
  using (id = (select auth.uid()) or (select public.has_role((select auth.uid()), 'admin')));
create policy "Update own profile" on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

-- Settings (single row)
create table public.admin_settings (
  id boolean primary key default true check (id),
  product_name text not null default 'Rexolve Drop',
  tagline text not null default 'Your project. Delivered securely.',
  support_email text,
  currency text not null default 'NGN',
  default_link_expiry_days integer check (default_link_expiry_days is null or default_link_expiry_days > 0),
  reference_prefix text not null default 'RXD',
  notify_admin_on_payment boolean not null default true,
  notify_admin_on_download boolean not null default true,
  notify_client_on_payment boolean not null default true,
  certificate_issuer text not null default 'Rexolve Drop',
  certificate_note text,
  certificate_ownership_terms text,
  updated_at timestamptz not null default now()
);
grant select, update on public.admin_settings to authenticated;
grant all on public.admin_settings to service_role;
alter table public.admin_settings enable row level security;
create policy "Admins read settings" on public.admin_settings for select to authenticated
  using ((select public.has_role((select auth.uid()), 'admin')));
create policy "Admins update settings" on public.admin_settings for update to authenticated
  using ((select public.has_role((select auth.uid()), 'admin')))
  with check ((select public.has_role((select auth.uid()), 'admin')));
-- The source migration seeds one default row. Keep this explicit seed for a
-- clean install; reconcile it with the source singleton before importing data.
insert into public.admin_settings default values;

-- Projects
create sequence public.project_reference_seq start 1001;

create table public.projects (
  id uuid primary key default gen_random_uuid(),
  reference text not null default '' unique,
  name text not null,
  client_name text not null default '',
  client_organization text,
  client_email text,
  description text,
  currency text not null default 'NGN',
  total_price numeric(14,2) not null default 0 check (total_price >= 0),
  amount_paid_offline numeric(14,2) not null default 0 check (amount_paid_offline >= 0),
  amount_paid_online numeric(14,2) not null default 0 check (amount_paid_online >= 0),
  outstanding_balance numeric(14,2) generated always as (greatest(total_price - amount_paid_offline - amount_paid_online, 0)) stored,
  payment_required boolean not null default false,
  allow_partial_payments boolean not null default false,
  min_partial_amount numeric(14,2) check (min_partial_amount is null or min_partial_amount > 0),
  payment_status public.payment_status not null default 'unpaid',
  status public.project_status not null default 'draft',
  preview_url text,
  video_url text,
  delivery_instructions text,
  delivery_date date,
  unlocked_at timestamptz,
  delivered_at timestamptz,
  created_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index projects_status_idx on public.projects (status, created_at desc);
grant select, insert, update, delete on public.projects to authenticated;
grant all on public.projects to service_role;
grant usage, select on sequence public.project_reference_seq to authenticated, service_role;
alter table public.projects enable row level security;
create policy "Admins manage projects" on public.projects for all to authenticated
  using ((select public.has_role((select auth.uid()), 'admin')))
  with check ((select public.has_role((select auth.uid()), 'admin')));

create table public.project_activity (
  id uuid primary key default gen_random_uuid(),
  project_id uuid references public.projects(id) on delete cascade,
  type text not null,
  actor text not null default 'system' check (actor in ('admin','client','system')),
  message text not null,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index project_activity_project_idx on public.project_activity (project_id, created_at desc);
create index project_activity_created_idx on public.project_activity (created_at desc);
grant select, insert on public.project_activity to authenticated;
grant all on public.project_activity to service_role;
alter table public.project_activity enable row level security;
create policy "Admins read activity" on public.project_activity for select to authenticated
  using ((select public.has_role((select auth.uid()), 'admin')));
create policy "Admins add activity" on public.project_activity for insert to authenticated
  with check ((select public.has_role((select auth.uid()), 'admin')) and actor = 'admin');

create or replace function public.projects_before_write()
returns trigger language plpgsql set search_path = public as $$
declare
  paid numeric;
  prefix text;
begin
  if tg_op = 'INSERT' and (new.reference is null or new.reference = '') then
    select reference_prefix into prefix from public.admin_settings limit 1;
    new.reference := coalesce(nullif(trim(prefix), ''), 'RXD') || '-' || to_char(now(), 'YYYY') || '-' ||
      lpad(nextval('public.project_reference_seq')::text, 4, '0');
  end if;
  if tg_op = 'UPDATE' then
    new.reference := old.reference;
  end if;
  new.updated_at := now();
  paid := new.amount_paid_offline + new.amount_paid_online;
  if new.total_price - paid <= 0 and new.total_price > 0 then
    new.payment_status := 'paid';
  elsif paid > 0 then
    new.payment_status := 'partial';
  else
    new.payment_status := 'unpaid';
  end if;
  if new.unlocked_at is null and new.status <> 'draft'
     and (not new.payment_required or new.total_price - paid <= 0) then
    new.unlocked_at := now();
  end if;
  return new;
end $$;
create trigger projects_before_write before insert or update on public.projects
  for each row execute function public.projects_before_write();

create or replace function public.projects_after_write()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    insert into public.project_activity (project_id, type, actor, message)
    values (new.id, 'project_created', 'admin', 'Project created');
  end if;
  if new.unlocked_at is not null and (tg_op = 'INSERT' or old.unlocked_at is null) then
    insert into public.project_activity (project_id, type, actor, message)
    values (new.id, 'project_unlocked', 'system', 'Project files unlocked for the client');
  end if;
  return new;
end $$;
revoke execute on function public.projects_after_write() from public, anon, authenticated;
create trigger projects_after_write after insert or update on public.projects
  for each row execute function public.projects_after_write();

-- Files
create table public.project_files (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  category public.file_category not null default 'other',
  name text not null,
  description text,
  storage_path text not null unique,
  size_bytes bigint not null default 0,
  mime_type text,
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);
create index project_files_project_idx on public.project_files (project_id, category, sort_order);
grant select, insert, update, delete on public.project_files to authenticated;
grant all on public.project_files to service_role;
alter table public.project_files enable row level security;
create policy "Admins manage files" on public.project_files for all to authenticated
  using ((select public.has_role((select auth.uid()), 'admin')))
  with check ((select public.has_role((select auth.uid()), 'admin')));

create table public.project_previews (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  kind text not null default 'screenshot' check (kind in ('screenshot','video')),
  storage_path text not null unique,
  caption text,
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);
create index project_previews_project_idx on public.project_previews (project_id, sort_order);
grant select, insert, update, delete on public.project_previews to authenticated;
grant all on public.project_previews to service_role;
alter table public.project_previews enable row level security;
create policy "Admins manage previews" on public.project_previews for all to authenticated
  using ((select public.has_role((select auth.uid()), 'admin')))
  with check ((select public.has_role((select auth.uid()), 'admin')));

-- Delivery links
create table public.delivery_tokens (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  token_hash text not null unique,
  token_ciphertext text not null,
  status public.token_status not null default 'active',
  expires_at timestamptz,
  access_count integer not null default 0,
  last_accessed_at timestamptz,
  revoked_at timestamptz,
  created_at timestamptz not null default now()
);
create unique index delivery_tokens_one_active_idx on public.delivery_tokens (project_id) where status = 'active';
create index delivery_tokens_project_idx on public.delivery_tokens (project_id, created_at desc);
grant select on public.delivery_tokens to authenticated;
grant all on public.delivery_tokens to service_role;
alter table public.delivery_tokens enable row level security;
create policy "Admins read delivery links" on public.delivery_tokens for select to authenticated
  using ((select public.has_role((select auth.uid()), 'admin')));

-- Payments (retained for historical compatibility; deprecated by migration 0003)
create table public.payments (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete restrict,
  delivery_token_id uuid references public.delivery_tokens(id) on delete set null,
  tx_ref text not null unique,
  flw_transaction_id text,
  amount numeric(14,2) not null check (amount > 0),
  amount_received numeric(14,2),
  currency text not null default 'NGN',
  status public.payment_tx_status not null default 'initiated',
  payer_email text,
  payment_method text,
  failure_reason text,
  verified_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index payments_flw_tx_idx on public.payments (flw_transaction_id) where flw_transaction_id is not null;
create index payments_project_idx on public.payments (project_id, created_at desc);
create index payments_status_idx on public.payments (status, created_at desc);
create index payments_token_idx on public.payments (delivery_token_id);
grant select on public.payments to authenticated;
grant all on public.payments to service_role;
alter table public.payments enable row level security;
create policy "Admins read payments" on public.payments for select to authenticated
  using ((select public.has_role((select auth.uid()), 'admin')));

-- Downloads
create table public.download_logs (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  file_id uuid references public.project_files(id) on delete set null,
  delivery_token_id uuid references public.delivery_tokens(id) on delete set null,
  file_name text not null,
  project_reference text not null,
  created_at timestamptz not null default now()
);
create index download_logs_project_idx on public.download_logs (project_id, created_at desc);
create index download_logs_created_idx on public.download_logs (created_at desc);
create index download_logs_file_idx on public.download_logs (file_id);
create index download_logs_token_idx on public.download_logs (delivery_token_id);
grant select on public.download_logs to authenticated;
grant all on public.download_logs to service_role;
alter table public.download_logs enable row level security;
create policy "Admins read downloads" on public.download_logs for select to authenticated
  using ((select public.has_role((select auth.uid()), 'admin')));

-- Certificates
create table public.delivery_certificates (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null unique references public.projects(id) on delete cascade,
  verification_code text not null unique,
  snapshot jsonb not null default '{}'::jsonb,
  issued_at timestamptz not null default now()
);
grant select on public.delivery_certificates to authenticated;
grant all on public.delivery_certificates to service_role;
alter table public.delivery_certificates enable row level security;
create policy "Admins read certificates" on public.delivery_certificates for select to authenticated
  using ((select public.has_role((select auth.uid()), 'admin')));

-- Confirm a verified payment exactly once
create or replace function public.confirm_payment(
  _tx_ref text, _flw_transaction_id text, _amount numeric, _method text
) returns jsonb language plpgsql security definer set search_path = public as $$
declare
  p public.payments%rowtype;
  pr public.projects%rowtype;
begin
  select * into p from public.payments where tx_ref = _tx_ref for update;
  if not found then
    return jsonb_build_object('result', 'not_found');
  end if;
  if p.status = 'successful' then
    return jsonb_build_object('result', 'duplicate', 'project_id', p.project_id);
  end if;
  update public.payments
     set status = 'successful', flw_transaction_id = _flw_transaction_id, amount_received = _amount,
         payment_method = _method, verified_at = now(), failure_reason = null, updated_at = now()
   where id = p.id;
  insert into public.project_activity (project_id, type, actor, message, metadata)
  values (p.project_id, 'payment_confirmed', 'system',
          'Payment of ' || p.currency || ' ' || to_char(_amount, 'FM999,999,999,990.00') || ' confirmed',
          jsonb_build_object('tx_ref', _tx_ref, 'amount', _amount));
  update public.projects set amount_paid_online = amount_paid_online + _amount
   where id = p.project_id returning * into pr;
  return jsonb_build_object('result', 'confirmed', 'project_id', p.project_id,
    'outstanding', pr.outstanding_balance, 'unlocked', pr.unlocked_at is not null);
end $$;
revoke execute on function public.confirm_payment(text, text, numeric, text) from public, anon, authenticated;
grant execute on function public.confirm_payment(text, text, numeric, text) to service_role;

-- Source: drizzle/migrations/0001_project_files_storage_access.sql
create policy "Admins manage project files storage" on storage.objects for all to authenticated
  using (bucket_id = 'project-files' and (select public.has_role((select auth.uid()), 'admin')))
  with check (bucket_id = 'project-files' and (select public.has_role((select auth.uid()), 'admin')));

-- Source: drizzle/migrations/0003_remove_payment_gate.sql
comment on column public.projects.payment_required is 'DEPRECATED: payments were removed; clients download as soon as a project is ready';
comment on column public.projects.total_price is 'DEPRECATED: payments were removed';
comment on column public.projects.amount_paid_offline is 'DEPRECATED: payments were removed';
comment on column public.projects.amount_paid_online is 'DEPRECATED: payments were removed';
comment on column public.projects.allow_partial_payments is 'DEPRECATED: payments were removed';
comment on column public.projects.min_partial_amount is 'DEPRECATED: payments were removed';
comment on column public.projects.payment_status is 'DEPRECATED: payments were removed';
comment on table public.payments is 'DEPRECATED: payments were removed; kept for history only';
