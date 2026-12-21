-- History must show every cancelled job assigned to the driver,
-- not only cancellations made by the driver.
create or replace view public.driver_jobs_cancelled_v1 as
select
  bl.id as job_id,
  bl.booking_id,
  bl.organization_id,
  bl.assigned_driver_id as driver_id,
  b.reference as booking_reference,
  b.booking_type,
  b.currency,
  bl.leg_number,
  bl.leg_kind,
  bl.status as leg_status,
  bl.pickup_address,
  bl.dropoff_address,
  format_location_preview(b.trip_configuration_raw -> 'pickup'::text) as pickup_preview,
  format_location_preview(b.trip_configuration_raw -> 'dropoff'::text) as dropoff_preview,
  bl.pickup_lat,
  bl.pickup_lng,
  bl.dropoff_lat,
  bl.dropoff_lng,
  bl.distance_miles,
  bl.duration_min,
  bl.vehicle_category_id,
  bl.vehicle_model_id,
  bl.assigned_vehicle_id,
  bl.assigned_at,
  bl.scheduled_at,
  bl.started_at,
  bl.arrived_at_pickup,
  bl.passenger_onboard_at,
  bl.cancelled_at,
  bl.cancel_reason,
  bl.cancelled_by,
  bl.created_at,
  b.passenger_count,
  b.bag_count,
  b.custom_requirements as notes,
  b.hours_requested,
  b.days_requested,
  driver_accepted_settlement_pence_for_leg(bl.id) as driver_payout_pence,
  coalesce(upgrades_agg.paid_extras_pence, 0) as paid_extras_pence,
  driver_accepted_settlement_pence_for_leg(bl.id) + coalesce(upgrades_agg.paid_extras_pence, 0) as driver_total_pence,
  b.currency as payout_currency
from booking_legs bl
join bookings b on b.id = bl.booking_id and b.deleted_at is null
left join lateral (
  select sum_paid_upgrades_driver_pence(bl.addons, b.trip_configuration_raw) as paid_extras_pence
) upgrades_agg on true
where bl.deleted_at is null
  and bl.status = 'CANCELLED'::leg_status
  and bl.assigned_driver_id is not null
  and bl.cancelled_at is not null;

grant select on public.driver_jobs_cancelled_v1 to anon, authenticated, service_role;
