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
