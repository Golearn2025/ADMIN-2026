-- Stamp trip times from driver status changes, including EN_ROUTE and ARRIVED.
-- Future writes no longer depend on the STARTED status name.

create or replace function public.stamp_leg_status_times()
returns trigger
language plpgsql
as $$
begin
  if tg_op = 'UPDATE' and old.status is not distinct from new.status then
    return new;
  end if;

  if new.status in ('EN_ROUTE', 'STARTED') and new.started_at is null then
    new.started_at := now();
  end if;

  if new.status = 'ARRIVED' then
    if new.arrived_at_pickup is null then
      new.arrived_at_pickup := now();
    end if;
    if new.waiting_started_at is null then
      new.waiting_started_at := now();
    end if;
  end if;

  if new.status in ('ONBOARD', 'IN_PROGRESS') and new.passenger_onboard_at is null then
    new.passenger_onboard_at := now();
  end if;

  if new.status = 'COMPLETED' and new.completed_at is null then
    new.completed_at := now();
  end if;

  return new;
end;
$$;

drop trigger if exists trg_stamp_leg_status_times on public.booking_legs;
create trigger trg_stamp_leg_status_times
before insert or update of status
on public.booking_legs
for each row
execute function public.stamp_leg_status_times();

create or replace function public.driver_update_job_status(p_leg_id uuid, p_status text)
returns jsonb
language plpgsql
security definer
as $$
DECLARE
  job_data JSONB;
  driver_id UUID;
  valid_statuses TEXT[] := ARRAY['EN_ROUTE', 'ARRIVED', 'STARTED', 'ONBOARD', 'IN_PROGRESS', 'COMPLETED'];
BEGIN
  SELECT id INTO driver_id
  FROM drivers
  WHERE auth_user_id = auth.uid()
    AND is_active = true;

  IF driver_id IS NULL THEN
    RETURN jsonb_build_object(
      'success', false,
      'error', 'Driver not found'
    );
  END IF;

  IF NOT (p_status = ANY(valid_statuses)) THEN
    RETURN jsonb_build_object(
      'success', false,
      'error', 'Invalid status: ' || p_status
    );
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM booking_legs
    WHERE id = p_leg_id
      AND assigned_driver_id = driver_id
  ) THEN
    RETURN jsonb_build_object(
      'success', false,
      'error', 'Job not assigned to this driver'
    );
  END IF;

  UPDATE booking_legs
  SET
    status = p_status::leg_status,
    updated_at = NOW(),
    started_at = CASE
      WHEN p_status IN ('EN_ROUTE', 'STARTED') AND started_at IS NULL THEN NOW()
      ELSE started_at
    END,
    arrived_at_pickup = CASE
      WHEN p_status = 'ARRIVED' AND arrived_at_pickup IS NULL THEN NOW()
      ELSE arrived_at_pickup
    END,
    waiting_started_at = CASE
      WHEN p_status = 'ARRIVED' AND waiting_started_at IS NULL THEN NOW()
      ELSE waiting_started_at
    END,
    passenger_onboard_at = CASE
      WHEN p_status IN ('ONBOARD', 'IN_PROGRESS') AND passenger_onboard_at IS NULL THEN NOW()
      ELSE passenger_onboard_at
    END,
    completed_at = CASE
      WHEN p_status = 'COMPLETED' AND completed_at IS NULL THEN NOW()
      ELSE completed_at
    END
  WHERE id = p_leg_id;

  SELECT jsonb_build_object(
    'job_id', id,
    'status', status,
    'updated_at', updated_at
  ) INTO job_data
  FROM booking_legs
  WHERE id = p_leg_id;

  RETURN jsonb_build_object(
    'success', true,
    'data', job_data
  );
END;
$$;

-- Reconstruct this trip from the SMS events fired by the EN_ROUTE and ARRIVED button presses.
update public.booking_legs l
set started_at = s.sent_at
from public.booking_sms_events s
where l.id = 'cc86651c-d1af-486e-903e-204551fb7515'
  and s.booking_id = l.booking_id
  and s.event_type = 'en_route'
  and l.started_at is null;

update public.booking_legs l
set
  arrived_at_pickup = s.sent_at,
  waiting_started_at = coalesce(l.waiting_started_at, s.sent_at)
from public.booking_sms_events s
where l.id = 'cc86651c-d1af-486e-903e-204551fb7515'
  and s.booking_id = l.booking_id
  and s.event_type = 'arrived'
  and l.arrived_at_pickup is null;
