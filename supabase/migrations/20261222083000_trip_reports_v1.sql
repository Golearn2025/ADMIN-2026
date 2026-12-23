insert into storage.buckets (id, name, public)
values ('trip-reports', 'trip-reports', false)
on conflict (id) do nothing;

create table if not exists public.trip_reports (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null,
  storage_path text not null,
  pin_count integer not null default 0,
  created_at timestamptz not null default now()
);

create index if not exists trip_reports_booking_created_idx
  on public.trip_reports (booking_id, created_at desc);

alter table public.trip_reports enable row level security;

create or replace view public.admin_trip_reports_v1 as
select id, booking_id, storage_path, pin_count, created_at
from public.trip_reports;

grant select on public.admin_trip_reports_v1 to authenticated, service_role;
