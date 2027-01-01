-- LOCAL DISPOSABLE STUB ONLY. Do not run against VL NEW or any live project.
-- Creates the reused identity tables and Supabase-like roles required to execute
-- the proposed Academy foundation on an empty local PostgreSQL cluster.

do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then
    create role anon nologin;
  end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then
    create role authenticated nologin;
  end if;
  if not exists (select 1 from pg_roles where rolname = 'service_role') then
    create role service_role nologin bypassrls;
  end if;
end
$$;

grant usage on schema public to anon, authenticated, service_role;

create table if not exists public.organizations (
  id uuid primary key
);

create table if not exists public.organization_members (
  organization_id uuid not null references public.organizations(id),
  user_id uuid not null,
  role text not null,
  primary key (organization_id, user_id)
);

create table if not exists public.drivers (
  id uuid primary key,
  organization_id uuid not null references public.organizations(id),
  user_id uuid null
);

grant select on table public.organizations to service_role;
grant select on table public.organization_members to service_role;
grant select on table public.drivers to service_role;
