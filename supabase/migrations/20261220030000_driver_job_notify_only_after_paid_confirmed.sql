-- Drivers must be notified only after the booking is paid and confirmed.
-- The Jobs list already uses this rule; notifications must match it.

create or replace function public.job_leg_is_offerable(p_booking_leg_id uuid)
returns boolean
language plpgsql
stable
security definer
set search_path to 'public'
as $function$
declare
  v_status text;
  v_assigned uuid;
  v_deleted_at timestamptz;
  v_booking_id uuid;
  v_booking_status text;
  v_booking_deleted_at timestamptz;
begin
  if p_booking_leg_id is null then
    return false;
  end if;

  select
    bl.status::text,
    bl.assigned_driver_id,
    bl.deleted_at,
    bl.booking_id
  into
    v_status,
    v_assigned,
    v_deleted_at,
    v_booking_id
  from public.booking_legs bl
  where bl.id = p_booking_leg_id;

  if not found then
    return false;
  end if;

  if v_deleted_at is not null then
    return false;
  end if;

  if v_status is distinct from 'PENDING' then
    return false;
  end if;

  if v_assigned is not null then
    return false;
  end if;

  select b.status::text, b.deleted_at
    into v_booking_status, v_booking_deleted_at
  from public.bookings b
  where b.id = v_booking_id;

  if not found or v_booking_deleted_at is not null then
    return false;
  end if;

  if v_booking_status is distinct from 'CONFIRMED' then
    return false;
  end if;

  if not public.booking_is_paid(v_booking_id) then
    return false;
  end if;

  return true;
end;
$function$;

comment on function public.job_leg_is_offerable(uuid) is
  'Driver job is offerable only when the leg is pending and unassigned, the booking is confirmed, and payment succeeded.';

create or replace function public.enqueue_driver_job_available_for_paid_booking(p_booking_id uuid)
returns integer
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_booking_reference text;
  v_booking_type text;
  v_currency text;
  v_count integer := 0;
begin
  if p_booking_id is null then
    return 0;
  end if;

  select b.reference, b.booking_type::text, b.currency
    into v_booking_reference, v_booking_type, v_currency
  from public.bookings b
  where b.id = p_booking_id
    and b.deleted_at is null
    and b.status = 'CONFIRMED'::public.booking_status
  limit 1;

  if not found then
    return 0;
  end if;

  if not public.booking_is_paid(p_booking_id) then
    return 0;
  end if;

  insert into public.notification_events (
    organization_id, event_type, source_module, priority, status,
    idempotency_key, booking_id, job_id, driver_id, payload
  )
  select
    bl.organization_id, 'driver_job_available', 'dispatch_payment_succeeded', 'high', 'pending',
    format('driver_job_available:payment_succeeded:%s:%s', bl.organization_id, bl.id),
    bl.booking_id, bl.id,
    case when dispatch.wave = 'direct' then dispatch.exclusive_driver_id else null end,
    jsonb_build_object(
      'event_type', 'driver_job_available',
      'booking_reference', v_booking_reference,
      'booking_type', v_booking_type,
      'currency', coalesce(v_currency, 'GBP'),
      'job_id', bl.id,
      'booking_id', bl.booking_id,
      'leg_kind', bl.leg_kind,
      'leg_number', bl.leg_number,
      'dispatch_wave', coalesce(dispatch.wave, 'open'),
      'exclusive_driver_id', dispatch.exclusive_driver_id,
      'push_title', case when dispatch.wave = 'direct' then 'Job reserved for you' else null end,
      'pickup_preview',
        case when lower(coalesce(bl.leg_kind::text, '')) = 'return'
          then public.format_location_preview(coalesce(b.trip_configuration_raw -> 'returnPickup', b.trip_configuration_raw -> 'dropoff'))
          else public.format_location_preview(b.trip_configuration_raw -> 'pickup') end,
      'dropoff_preview',
        case when lower(coalesce(bl.leg_kind::text, '')) = 'return'
          then public.format_location_preview(coalesce(b.trip_configuration_raw -> 'returnDropoff', b.trip_configuration_raw -> 'pickup'))
          else public.format_location_preview(b.trip_configuration_raw -> 'dropoff') end,
      'scheduled_at', bl.scheduled_at,
      'job_urgency', case when greatest(extract(epoch from bl.scheduled_at - now()) / 60.0, 0) <= 60 then 'ASAP' else 'Pre-Book' end,
      'passenger_count', coalesce(b.passenger_count, 0),
      'bag_count', coalesce(b.bag_count, 0),
      'hours_requested', b.hours_requested,
      'days_requested', b.days_requested,
      'booking_duration_label',
        case
          when lower(v_booking_type) = 'hourly' and coalesce(b.hours_requested, 0) > 0
            then b.hours_requested::text || 'h'
          when lower(v_booking_type) = 'daily' and coalesce(b.days_requested, 0) > 0
            then b.days_requested::text || ' day' || case when b.days_requested > 1 then 's' else '' end
          else null
        end,
      'driver_rate_per_hour_display',
        case
          when lower(v_booking_type) = 'hourly' and coalesce(b.hours_requested, 0) > 0 then
            public.driver_payout_display_label(
              public.driver_offer_base_payout_for_leg(bl.id, bl.scheduled_at, bl.organization_id)
              / b.hours_requested
            ) || '/h'
          else null
        end,
      'driver_rate_per_day_display',
        case
          when lower(v_booking_type) = 'daily' and coalesce(b.days_requested, 0) > 0 then
            public.driver_payout_display_label(
              public.driver_offer_base_payout_for_leg(bl.id, bl.scheduled_at, bl.organization_id)
              / b.days_requested
            ) || '/day'
          else null
        end,
      'distance_label',
        case
          when lower(v_booking_type) in ('hourly', 'daily') then 'As directed'
          else coalesce(bl.distance_miles::text, '0') || ' mi'
        end,
      'partner_leg_scheduled_at', partner.scheduled_at,
      'vehicle_category_id', bl.vehicle_category_id,
      'vehicle_model_id', bl.vehicle_model_id,
      'distance_miles', bl.distance_miles,
      'duration_min', bl.duration_min,
      'stops_count', coalesce((select count(*)::int from jsonb_array_elements(case when jsonb_typeof(bl.stops_raw) = 'array' then bl.stops_raw else '[]'::jsonb end)), 0),
      'driver_payout_pence', base_payout.base_pence,
      'paid_extras_pence', extras_payout.extras_pence,
      'paid_extras_count', extras_payout.extras_count,
      'driver_total_pence', base_payout.base_pence + extras_payout.extras_pence,
      'driver_payout_display_gbp', public.driver_payout_whole_gbp(base_payout.base_pence + extras_payout.extras_pence),
      'driver_payout_display', public.driver_payout_display_label(base_payout.base_pence + extras_payout.extras_pence),
      'driver_payout_display_base_gbp', public.driver_payout_whole_gbp(base_payout.base_pence),
      'driver_payout_display_base', public.driver_payout_display_label(base_payout.base_pence),
      'payout_currency', coalesce(v_currency, 'GBP'),
      'current_payout_factor', public.resolve_payout_tier_factor(
        bl.scheduled_at,
        bl.organization_id,
        public.resolve_driver_payout_tier_group(b.booking_type::text, b.hours_requested, b.days_requested),
        bl.vehicle_category_id
      ),
      'payout_tier_group', public.resolve_driver_payout_tier_group(b.booking_type::text, b.hours_requested, b.days_requested)::text
    )
  from public.booking_legs bl
  join public.bookings b on b.id = bl.booking_id
  left join lateral (
    select r.wave, r.exclusive_driver_id
    from public.job_dispatch_runs r
    where r.booking_leg_id = bl.id and r.status = 'active'
    order by r.started_at desc
    limit 1
  ) dispatch on true
  left join lateral (
    select bl2.scheduled_at from public.booking_legs bl2
    where bl2.booking_id = bl.booking_id and bl2.id <> bl.id and bl2.deleted_at is null
    order by bl2.leg_number limit 1
  ) partner on true
  cross join lateral (
    select public.driver_offer_base_payout_for_leg(bl.id, bl.scheduled_at, bl.organization_id) as base_pence
  ) base_payout
  cross join lateral (
    select
      public.sum_paid_upgrades_driver_pence(bl.addons, b.trip_configuration_raw) as extras_pence,
      jsonb_array_length(coalesce(public.enrich_paid_upgrades_enriched(bl.addons, b.trip_configuration_raw), '[]'::jsonb)) as extras_count
  ) extras_payout
  where bl.booking_id = p_booking_id
    and bl.status = 'PENDING'
    and bl.assigned_driver_id is null
    and bl.deleted_at is null
  on conflict (organization_id, idempotency_key) do nothing;

  get diagnostics v_count = row_count;
  return v_count;
end;
$function$;

create or replace function public.enqueue_driver_job_available_on_payment_succeeded()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $function$
begin
  if new.status <> 'succeeded' then
    return new;
  end if;

  if tg_op = 'UPDATE' and coalesce(old.status::text, '') = 'succeeded' then
    return new;
  end if;

  perform public.enqueue_driver_job_available_for_paid_booking(new.booking_id);
  return new;
end;
$function$;

create or replace function public.enqueue_driver_job_available_on_booking_confirmed()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $function$
begin
  if new.status is distinct from 'CONFIRMED'::public.booking_status then
    return new;
  end if;

  if tg_op = 'UPDATE' and old.status is not distinct from new.status then
    return new;
  end if;

  perform public.enqueue_driver_job_available_for_paid_booking(new.id);
  return new;
end;
$function$;

drop trigger if exists on_booking_confirmed_enqueue_driver_job_available on public.bookings;
create trigger on_booking_confirmed_enqueue_driver_job_available
after insert or update of status on public.bookings
for each row
execute function public.enqueue_driver_job_available_on_booking_confirmed();

create or replace function public.enqueue_driver_job_available_on_pending_leg()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_booking_reference text;
  v_booking_type text;
  v_currency text;
  v_booking_status text;
  v_idempotency_key text;
begin
  if new.status <> 'PENDING' or new.assigned_driver_id is not null or new.deleted_at is not null then
    return new;
  end if;

  if tg_op = 'UPDATE' then
    if coalesce(old.status::text, '') = 'PENDING'
       and old.assigned_driver_id is null
       and old.deleted_at is null then
      return new;
    end if;
  end if;

  -- New unpaid bookings create a pending leg immediately. Notify only after pay + confirm.
  -- This path remains for reoffers, for example after admin unassign.
  select b.reference, b.booking_type::text, b.currency, b.status::text
    into v_booking_reference, v_booking_type, v_currency, v_booking_status
  from public.bookings b
  where b.id = new.booking_id
    and b.deleted_at is null
  limit 1;

  if v_booking_status is distinct from 'CONFIRMED' then
    return new;
  end if;

  if not public.booking_is_paid(new.booking_id) then
    return new;
  end if;

  v_idempotency_key := format(
    'driver_job_available:%s:%s:pending:%s',
    new.organization_id,
    new.id,
    to_char(timezone('utc', now()), 'YYYYMMDDHH24MISS')
  );

  insert into public.notification_events (
    organization_id,
    event_type,
    source_module,
    priority,
    status,
    idempotency_key,
    booking_id,
    job_id,
    payload
  )
  values (
    new.organization_id,
    'driver_job_available',
    'dispatch_pending_leg',
    'high',
    'pending',
    v_idempotency_key,
    new.booking_id,
    new.id,
    jsonb_build_object(
      'booking_reference', v_booking_reference,
      'booking_type', v_booking_type,
      'currency', v_currency,
      'job_id', new.id,
      'booking_id', new.booking_id,
      'pickup_address', new.pickup_address,
      'dropoff_address', new.dropoff_address,
      'scheduled_at', new.scheduled_at,
      'vehicle_category_id', new.vehicle_category_id,
      'vehicle_model_id', new.vehicle_model_id
    )
  )
  on conflict (organization_id, idempotency_key) do nothing;

  return new;
end;
$function$;

-- Stop any unpaid "new job" pushes that are still waiting to send.
update public.notification_events ne
set status = 'cancelled',
    dead_letter_reason = 'job_not_offerable_unpaid_or_unconfirmed',
    updated_at = now()
where ne.event_type = 'driver_job_available'
  and ne.status in ('pending', 'ready', 'processing', 'failed_retryable')
  and ne.job_id is not null
  and public.job_leg_is_offerable(ne.job_id) is not true;
