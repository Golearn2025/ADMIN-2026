-- GPS breadcrumbs for trip replay and disputes.
-- Admin reads go through views. Raw table is write/storage only.

create table if not exists public.driver_location_history (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid,
  driver_id uuid not null references public.drivers(id),
  booking_id uuid,
  booking_leg_id uuid,
  lat numeric not null,
  lng numeric not null,
  heading double precision,
  source text not null default 'gps',
  trip_status text,
  recorded_at timestamptz not null default now()
);

create index if not exists driver_location_history_leg_recorded_idx
  on public.driver_location_history (booking_leg_id, recorded_at);

create index if not exists driver_location_history_booking_recorded_idx
  on public.driver_location_history (booking_id, recorded_at);

create index if not exists driver_location_history_recorded_idx
  on public.driver_location_history (recorded_at);

alter table public.driver_location_history enable row level security;

create or replace function public.gps_distance_m(
  a_lat double precision,
  a_lng double precision,
  b_lat double precision,
  b_lng double precision
) returns double precision
language sql
immutable
as $$
  select 2 * 6371000 * asin(
    sqrt(
      power(sin(radians(b_lat - a_lat) / 2), 2) +
      cos(radians(a_lat)) * cos(radians(b_lat)) *
      power(sin(radians(b_lng - a_lng) / 2), 2)
    )
  );
$$;

create or replace function public.active_leg_for_driver(p_driver_id uuid)
returns table (
  booking_id uuid,
  booking_leg_id uuid,
  organization_id uuid,
  trip_status text
)
language sql
stable
as $$
  select l.booking_id, l.id, l.organization_id, l.status::text
  from public.booking_legs l
  where l.assigned_driver_id = p_driver_id
    and l.deleted_at is null
    and l.status in ('ASSIGNED', 'ACCEPTED', 'EN_ROUTE', 'ARRIVED', 'STARTED', 'ONBOARD', 'IN_PROGRESS')
  order by l.scheduled_at asc nulls last
  limit 1;
$$;

create or replace function public.record_driver_location_history()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_org uuid;
  v_leg record;
  v_last record;
  v_moved double precision;
  v_age interval;
begin
  if new.lat is null or new.lng is null then
    return new;
  end if;

  select d.organization_id into v_org
  from public.drivers d
  where d.id = new.driver_id;

  select * into v_leg from public.active_leg_for_driver(new.driver_id);

  select h.lat, h.lng, h.recorded_at
    into v_last
  from public.driver_location_history h
  where h.driver_id = new.driver_id
    and h.source = 'gps'
  order by h.recorded_at desc
  limit 1;

  if v_last.recorded_at is not null then
    v_moved := public.gps_distance_m(v_last.lat, v_last.lng, new.lat, new.lng);
    v_age := now() - v_last.recorded_at;
    if v_age < interval '10 seconds' then
      return new;
    end if;
    if v_moved < 15 and v_age < interval '60 seconds' then
      return new;
    end if;
  end if;

  insert into public.driver_location_history (
    organization_id, driver_id, booking_id, booking_leg_id,
    lat, lng, heading, source, trip_status, recorded_at
  ) values (
    coalesce(v_leg.organization_id, v_org),
    new.driver_id,
    v_leg.booking_id,
    v_leg.booking_leg_id,
    new.lat,
    new.lng,
    new.heading,
    'gps',
    v_leg.trip_status,
    coalesce(new.updated_at, now())
  );

  return new;
end;
$$;

drop trigger if exists trg_record_driver_location_history on public.driver_locations;
create trigger trg_record_driver_location_history
after insert or update of lat, lng, heading, updated_at
on public.driver_locations
for each row
execute function public.record_driver_location_history();

create or replace function public.record_trip_status_pin()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_loc record;
begin
  if new.assigned_driver_id is null then
    return new;
  end if;
  if tg_op = 'UPDATE' and old.status is not distinct from new.status then
    return new;
  end if;
  if new.status not in ('EN_ROUTE', 'ARRIVED', 'STARTED', 'ONBOARD', 'IN_PROGRESS', 'COMPLETED') then
    return new;
  end if;

  select lat, lng, heading into v_loc
  from public.driver_locations
  where driver_id = new.assigned_driver_id;

  if v_loc.lat is null or v_loc.lng is null then
    return new;
  end if;

  insert into public.driver_location_history (
    organization_id, driver_id, booking_id, booking_leg_id,
    lat, lng, heading, source, trip_status, recorded_at
  ) values (
    new.organization_id,
    new.assigned_driver_id,
    new.booking_id,
    new.id,
    v_loc.lat,
    v_loc.lng,
    v_loc.heading,
    'status',
    new.status::text,
    now()
  );

  return new;
end;
$$;

drop trigger if exists trg_record_trip_status_pin on public.booking_legs;
create trigger trg_record_trip_status_pin
after insert or update of status
on public.booking_legs
for each row
execute function public.record_trip_status_pin();

create or replace view public.admin_trip_replay_v1 as
select
  b.id as booking_id,
  b.reference,
  b.status as booking_status,
  l.id as booking_leg_id,
  l.status as trip_status,
  l.scheduled_at,
  l.pickup_address,
  l.pickup_lat,
  l.pickup_lng,
  l.dropoff_address,
  l.dropoff_lat,
  l.dropoff_lng,
  l.assigned_driver_id as driver_id,
  trim(concat(d.first_name, ' ', d.last_name)) as driver_name,
  v.license_plate as plate_number,
  l.started_at,
  l.arrived_at_pickup,
  l.passenger_onboard_at,
  l.completed_at,
  (
    select count(*)
    from public.driver_location_history h
    where h.booking_id = b.id
      and h.recorded_at >= now() - interval '90 days'
  ) as pin_count
from public.bookings b
join public.booking_legs l on l.booking_id = b.id and l.deleted_at is null
left join public.drivers d on d.id = l.assigned_driver_id
left join public.vehicles v on v.id = l.assigned_vehicle_id
where b.deleted_at is null;

create or replace view public.admin_trip_trail_v1 as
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
  h.recorded_at
from public.driver_location_history h
where h.recorded_at >= now() - interval '90 days';

grant select on public.admin_trip_replay_v1 to authenticated, service_role;
grant select on public.admin_trip_trail_v1 to authenticated, service_role;

insert into public.driver_location_history (
  organization_id, driver_id, booking_id, booking_leg_id,
  lat, lng, heading, source, trip_status, recorded_at
)
select
  l.organization_id,
  dl.driver_id,
  l.booking_id,
  l.id,
  dl.lat,
  dl.lng,
  dl.heading,
  'gps',
  l.status::text,
  coalesce(dl.updated_at, now())
from public.driver_locations dl
join public.booking_legs l
  on l.assigned_driver_id = dl.driver_id
 and l.deleted_at is null
 and l.status in ('ASSIGNED', 'ACCEPTED', 'EN_ROUTE', 'ARRIVED', 'STARTED', 'ONBOARD', 'IN_PROGRESS')
where dl.lat is not null
  and dl.lng is not null;

select cron.schedule(
  'purge-driver-location-history-90d',
  '20 3 * * *',
  $$delete from public.driver_location_history where recorded_at < now() - interval '90 days'$$
);
