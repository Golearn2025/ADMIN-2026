alter table public.driver_location_history
  add column if not exists place_label text;

drop view if exists public.admin_trip_trail_v1;

create view public.admin_trip_trail_v1 as
select
  h.id,
  h.booking_id,
  h.booking_leg_id,
  h.driver_id,
  h.lat,
  h.lng,
  h.heading,
  h.source,
  h.trip_status,
  h.place_label,
  h.recorded_at
from public.driver_location_history h
where h.recorded_at >= now() - interval '90 days';

grant select on public.admin_trip_trail_v1 to authenticated, service_role;
