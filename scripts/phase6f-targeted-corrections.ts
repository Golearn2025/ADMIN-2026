import { execFileSync, spawn } from "node:child_process";

const DB = {
  host: "127.0.0.1",
  port: "55432",
  user: "postgres",
  database: "phase6f_rc",
};

const ORG = "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa";
const READY_DRIVER = "d2222222-2222-4222-8222-222222222222";
const READY_AUTH = "22222222-2222-2222-2222-222222222222";
const READY_VEHICLE = "e2222222-2222-4222-8222-222222222222";
const SECOND_VEHICLE = "e5555555-5555-4555-8555-555555555555";
const STAFF_USER = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1";
const OTHER_STAFF = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1";

type Result = { name: string; ok: boolean; detail?: string };
const results: Result[] = [];
let originalPhotoUrl = "";
let originalPhotoStatus = "";

function psql(sql: string): string {
  return execFileSync(
    "psql",
    ["-h", DB.host, "-p", DB.port, "-U", DB.user, "-d", DB.database, "-v", "ON_ERROR_STOP=1", "-At", "-c", sql],
    { encoding: "utf8" }
  ).trim();
}

function lastLine(output: string) {
  const lines = output.split("\n").map((line) => line.trim()).filter(Boolean);
  return lines[lines.length - 1] || "";
}

function record(name: string, ok: boolean, detail?: string) {
  results.push({ name, ok, detail });
  console.log(`${ok ? "PASS" : "FAIL"} ${name}${!ok && detail ? `: ${detail}` : ""}`);
}

function otherOrgId() {
  return psql(`SELECT id FROM organizations WHERE id IS DISTINCT FROM '${ORG}' LIMIT 1;`);
}

function setupFixtures() {
  const otherOrg = otherOrgId();
  psql(`
    CREATE SCHEMA IF NOT EXISTS auth;
    CREATE TABLE IF NOT EXISTS auth.users (
      id uuid PRIMARY KEY
    );
    INSERT INTO auth.users (id)
    VALUES
      ('${STAFF_USER}'),
      ('${OTHER_STAFF}'),
      ('${READY_AUTH}')
    ON CONFLICT (id) DO NOTHING;

    CREATE TABLE IF NOT EXISTS public.organization_members (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
      user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
      role text NOT NULL,
      created_at timestamptz DEFAULT now(),
      updated_at timestamptz NOT NULL DEFAULT now(),
      CONSTRAINT organization_members_organization_id_user_id_key UNIQUE (organization_id, user_id),
      CONSTRAINT organization_members_role_check CHECK (
        role = ANY (ARRAY['root'::text, 'owner'::text, 'admin'::text, 'dispatcher'::text, 'operator'::text, 'kiosk'::text, 'corp_admin'::text, 'corp_booker'::text, 'corp_finance'::text, 'corp_traveler'::text])
      )
    );
    ALTER TABLE public.organization_members
      ALTER COLUMN updated_at SET DEFAULT now();
    UPDATE public.organization_members SET updated_at = coalesce(updated_at, now()) WHERE updated_at IS NULL;
    ALTER TABLE public.organization_members
      ALTER COLUMN updated_at SET NOT NULL;
    DO $$
    BEGIN
      IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'organization_members_organization_id_fkey'
      ) THEN
        ALTER TABLE public.organization_members
          ADD CONSTRAINT organization_members_organization_id_fkey
          FOREIGN KEY (organization_id) REFERENCES public.organizations(id) ON DELETE CASCADE;
      END IF;
      IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'organization_members_user_id_fkey'
      ) THEN
        ALTER TABLE public.organization_members
          ADD CONSTRAINT organization_members_user_id_fkey
          FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
      END IF;
      IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'organization_members_organization_id_user_id_key'
      ) THEN
        ALTER TABLE public.organization_members
          ADD CONSTRAINT organization_members_organization_id_user_id_key UNIQUE (organization_id, user_id);
      END IF;
      IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'organization_members_role_check'
      ) THEN
        ALTER TABLE public.organization_members
          ADD CONSTRAINT organization_members_role_check CHECK (
            role = ANY (ARRAY['root'::text, 'owner'::text, 'admin'::text, 'dispatcher'::text, 'operator'::text, 'kiosk'::text, 'corp_admin'::text, 'corp_booker'::text, 'corp_finance'::text, 'corp_traveler'::text])
          );
      END IF;
    END
    $$;
    CREATE INDEX IF NOT EXISTS idx_organization_members_organization_id
      ON public.organization_members (organization_id);
    CREATE INDEX IF NOT EXISTS ix_org_members_user
      ON public.organization_members (user_id);

    DELETE FROM public.organization_members WHERE user_id IN ('${STAFF_USER}', '${OTHER_STAFF}');
    INSERT INTO public.organization_members (organization_id, user_id, role)
    VALUES
      ('${ORG}', '${STAFF_USER}', 'admin'),
      ('${otherOrg}', '${OTHER_STAFF}', 'admin');
  `);
  originalPhotoUrl = psql(`SELECT coalesce(profile_photo_url, '') FROM drivers WHERE id = '${READY_DRIVER}';`);
  originalPhotoStatus = psql(`SELECT coalesce(profile_photo_status, '') FROM drivers WHERE id = '${READY_DRIVER}';`);
}

function insertPendingLeg(
  legId: string,
  bookingId: string,
  modelId = "test-model",
  categoryId = "saloon",
  hoursAhead = 3
) {
  psql(`
    INSERT INTO public.bookings (
      id, organization_id, customer_id, reference, booking_type, status, currency,
      trip_configuration_raw, payment_flow_version, payment_intent_kind, source
    )
    SELECT
      '${bookingId}', organization_id, customer_id, 'P6F-' || substr('${bookingId}', 1, 8),
      booking_type, 'CONFIRMED', currency, trip_configuration_raw, payment_flow_version,
      payment_intent_kind, source
    FROM public.bookings
    WHERE id::text NOT LIKE 'b6f%'
    LIMIT 1;
    INSERT INTO public.booking_legs (
      id, booking_id, organization_id, status, vehicle_category_id, vehicle_model_id, scheduled_at
    ) VALUES (
      '${legId}', '${bookingId}', '${ORG}', 'PENDING', '${categoryId}', '${modelId}', now() + interval '${hoursAhead} hours'
    );
  `);
}

function closeLeg(legId: string) {
  psql(`UPDATE public.booking_legs SET status = 'COMPLETED', completed_at = now() WHERE id = '${legId}';`);
}

function asDriver(sql: string) {
  return lastLine(
    psql(`
      SELECT set_config('request.jwt.claim.sub', '${READY_AUTH}', true);
      SELECT set_config('request.jwt.claim.role', 'authenticated', true);
      SELECT set_config('request.jwt.claims', '{"sub":"${READY_AUTH}","role":"authenticated"}', true);
      ${sql}
    `)
  );
}

function asService(sql: string) {
  return lastLine(
    psql(`
      SELECT set_config('request.jwt.claim.sub', '', true);
      SELECT set_config('request.jwt.claim.role', 'service_role', true);
      SELECT set_config('request.jwt.claims', '{"role":"service_role"}', true);
      ${sql}
    `)
  );
}

function asStaff(sql: string, staffUserId = STAFF_USER) {
  return lastLine(
    psql(`
      SELECT set_config('request.jwt.claim.sub', '${staffUserId}', true);
      SELECT set_config('request.jwt.claim.role', 'authenticated', true);
      SELECT set_config('request.jwt.claims', '{"sub":"${staffUserId}","role":"authenticated"}', true);
      ${sql}
    `)
  );
}

function asPostgresNoJwt(sql: string) {
  return lastLine(
    psql(`
      SELECT set_config('request.jwt.claim.sub', '', true);
      SELECT set_config('request.jwt.claim.role', '', true);
      SELECT set_config('request.jwt.claims', '', true);
      ${sql}
    `)
  );
}

function cleanup() {
  psql(`
    DELETE FROM public.audit_logs
      WHERE entity_id::text LIKE 'c6f%'
         OR new_value ->> 'incident_id' LIKE 'f6f%';
    DELETE FROM public.job_eligibility_incidents WHERE id::text LIKE 'f6f%' OR booking_leg_id::text LIKE 'c6f%';
    DELETE FROM public.booking_legs WHERE id::text LIKE 'c6f%';
    DELETE FROM public.bookings WHERE id::text LIKE 'b6f%';
    DELETE FROM public.document_field_sets WHERE vehicle_id = '${SECOND_VEHICLE}';
    DELETE FROM public.vehicle_documents WHERE vehicle_id = '${SECOND_VEHICLE}';
    DELETE FROM public.vehicles WHERE id = '${SECOND_VEHICLE}';
    ALTER TABLE public.vehicles DISABLE TRIGGER check_vehicle_year;
    UPDATE public.vehicles SET year = 2024 WHERE id = '${READY_VEHICLE}';
    ALTER TABLE public.vehicles ALTER COLUMN year SET NOT NULL;
    ALTER TABLE public.vehicles ENABLE TRIGGER check_vehicle_year;
    UPDATE public.drivers d
      SET profile_photo_url = NULLIF('${originalPhotoUrl.replace(/'/g, "''")}', ''),
          profile_photo_status = NULLIF('${originalPhotoStatus.replace(/'/g, "''")}', '')
      WHERE d.id = '${READY_DRIVER}';
  `);
}

function cloneSecondVehicle(ineligible: boolean) {
  psql(`
    DELETE FROM public.document_field_sets WHERE vehicle_id = '${SECOND_VEHICLE}';
    DELETE FROM public.vehicle_documents WHERE vehicle_id = '${SECOND_VEHICLE}';
    DELETE FROM public.vehicles WHERE id = '${SECOND_VEHICLE}';
    INSERT INTO public.vehicles (
      id, organization_id, driver_id, license_plate, year, make, model, model_id, category_id, color_id, status, max_passengers
    )
    SELECT
      '${SECOND_VEHICLE}', organization_id, driver_id, 'TESTTWO', year, make, model, model_id, category_id, color_id, 'active', max_passengers
    FROM public.vehicles WHERE id = '${READY_VEHICLE}';
    INSERT INTO public.vehicle_documents (
      vehicle_id, document_type, status, expiry_date, file_url, file_name, issuing_authority, licence_number, metadata
    )
    SELECT
      '${SECOND_VEHICLE}', document_type, status,
      CASE WHEN ${ineligible ? "true" : "false"} AND document_type = 'insurance_certificate' THEN DATE '2025-01-01' ELSE expiry_date END,
      file_url, file_name, issuing_authority, licence_number, metadata
    FROM public.vehicle_documents
    WHERE vehicle_id = '${READY_VEHICLE}';
    INSERT INTO public.document_field_sets (
      organization_id, driver_id, vehicle_id, entity_type, document_id, document_type, layer, fields, source_document_id
    )
    SELECT
      dfs.organization_id, dfs.driver_id, '${SECOND_VEHICLE}', dfs.entity_type, vd_new.id, dfs.document_type, dfs.layer, dfs.fields, dfs.source_document_id
    FROM public.document_field_sets dfs
    JOIN public.vehicle_documents vd_old ON vd_old.id = dfs.document_id
    JOIN public.vehicle_documents vd_new
      ON vd_new.vehicle_id = '${SECOND_VEHICLE}'
     AND vd_new.document_type = vd_old.document_type
    WHERE dfs.vehicle_id = '${READY_VEHICLE}';
    UPDATE public.vehicles SET updated_at = now() + interval '1 minute'
      WHERE id = '${ineligible ? SECOND_VEHICLE : READY_VEHICLE}';
  `);
}

function runConcurrent(sql: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const child = spawn("psql", ["-h", DB.host, "-p", DB.port, "-U", DB.user, "-d", DB.database, "-v", "ON_ERROR_STOP=1", "-At", "-c", sql]);
    let out = "";
    let err = "";
    child.stdout.on("data", (chunk) => {
      out += String(chunk);
    });
    child.stderr.on("data", (chunk) => {
      err += String(chunk);
    });
    child.on("close", (code) => {
      if (code === 0) resolve(out.trim());
      else reject(new Error(err || out));
    });
  });
}

async function main() {
  setupFixtures();
  cleanup();
  const otherOrg = otherOrgId();

  const oneVehicleLeg = "c6f11111-1111-4111-8111-111111111111";
  insertPendingLeg(oneVehicleLeg, "b6f11111-1111-4111-8111-111111111111");
  const oneVehicle = asDriver(`SELECT public.driver_accept_job('${oneVehicleLeg}'::uuid, '${READY_DRIVER}'::uuid);`);
  const oneAssigned = psql(`SELECT assigned_vehicle_id FROM booking_legs WHERE id = '${oneVehicleLeg}';`);
  record("driver with one vehicle persists assigned_vehicle_id", oneVehicle.includes('"success": true') && oneAssigned === READY_VEHICLE, oneAssigned);

  asDriver(`SELECT public.driver_update_job_status('${oneVehicleLeg}'::uuid, 'EN_ROUTE');`);
  const preserved = psql(`SELECT assigned_vehicle_id FROM booking_legs WHERE id = '${oneVehicleLeg}';`);
  record("accepted vehicle preserved when status changes", preserved === READY_VEHICLE, preserved);
  closeLeg(oneVehicleLeg);

  cloneSecondVehicle(false);
  const twoLeg = "c6f22222-2222-4222-8222-222222222222";
  insertPendingLeg(twoLeg, "b6f22222-2222-4222-8222-222222222222", "test-model", "saloon", 8);
  asDriver(`SELECT public.driver_accept_job('${twoLeg}'::uuid, '${READY_DRIVER}'::uuid);`);
  const twoAssigned = psql(`SELECT assigned_vehicle_id FROM booking_legs WHERE id = '${twoLeg}';`);
  record(
    "driver with two active vehicles persists an eligible associated vehicle",
    twoAssigned === READY_VEHICLE || twoAssigned === SECOND_VEHICLE,
    twoAssigned
  );
  closeLeg(twoLeg);

  cloneSecondVehicle(true);
  psql(`UPDATE public.vehicles SET updated_at = now() - interval '1 day' WHERE id = '${READY_VEHICLE}';`);
  const mixedLeg = "c6f33333-3333-4333-8333-333333333333";
  insertPendingLeg(mixedLeg, "b6f33333-3333-4333-8333-333333333333", "test-model", "saloon", 12);
  const mixedEligibility = asService(`SELECT public.driver_job_eligibility('${READY_DRIVER}'::uuid, NULL, '${mixedLeg}'::uuid) ->> 'vehicle_id';`);
  asDriver(`SELECT public.driver_accept_job('${mixedLeg}'::uuid, '${READY_DRIVER}'::uuid);`);
  const mixedAssigned = psql(`SELECT assigned_vehicle_id FROM booking_legs WHERE id = '${mixedLeg}';`);
  record(
    "first vehicle ineligible, second eligible is persisted",
    mixedEligibility === READY_VEHICLE && mixedAssigned === READY_VEHICLE,
    `${mixedEligibility}/${mixedAssigned}`
  );
  closeLeg(mixedLeg);
  cloneSecondVehicle(true);

  const categoryLeg = "c6f44444-4444-4444-8444-444444444444";
  insertPendingLeg(categoryLeg, "b6f44444-4444-4444-8444-444444444444", "test-model", "saloon", 16);
  asDriver(`SELECT public.driver_accept_job('${categoryLeg}'::uuid, '${READY_DRIVER}'::uuid);`);
  const categoryAssigned = psql(`SELECT assigned_vehicle_id FROM booking_legs WHERE id = '${categoryLeg}';`);
  record("specific category and model assignment persists matching vehicle", categoryAssigned === READY_VEHICLE, categoryAssigned);
  closeLeg(categoryLeg);

  const mismatchLeg = "c6f55555-5555-4555-8555-555555555555";
  insertPendingLeg(mismatchLeg, "b6f55555-5555-4555-8555-555555555555", "other-model", "luxury", 20);
  const mismatch = asDriver(`SELECT public.driver_accept_job('${mismatchLeg}'::uuid, '${READY_DRIVER}'::uuid);`);
  record("specific category and model rejects unmatched booking", mismatch.includes('"success": false') || mismatch.includes('"success":false'), mismatch);

  const threeArgLeg = "c6f66666-6666-4666-8666-666666666666";
  insertPendingLeg(threeArgLeg, "b6f66666-6666-4666-8666-666666666666", "test-model", "saloon", 24);
  const threeArg = asDriver(`SELECT public.driver_accept_job('${READY_DRIVER}'::uuid, '${READY_VEHICLE}'::uuid, '${threeArgLeg}'::uuid);`);
  const threeAssigned = psql(`SELECT assigned_vehicle_id FROM booking_legs WHERE id = '${threeArgLeg}';`);
  record("three-argument accept persists the supplied eligible vehicle", threeArg === "t" && threeAssigned === READY_VEHICLE, `${threeArg}/${threeAssigned}`);

  const unauth = lastLine(
    psql(`
      SELECT set_config('request.jwt.claim.sub', '', true);
      SELECT set_config('request.jwt.claim.role', 'anon', true);
      SELECT public.driver_accept_job('${mismatchLeg}'::uuid, '${READY_DRIVER}'::uuid);
    `)
  );
  record("unauthenticated accept is rejected", unauth.includes("Authenticated driver identity is required") || unauth.includes('"success": false'), unauth);

  const eligibilitySelf = asDriver(`SELECT public.driver_job_eligibility('${READY_DRIVER}'::uuid, NULL, NULL) ->> 'ok';`);
  record("authenticated driver can read own eligibility", eligibilitySelf === "true", eligibilitySelf);

  psql(`
    ALTER TABLE public.vehicles DISABLE TRIGGER check_vehicle_year;
    ALTER TABLE public.vehicles ALTER COLUMN year DROP NOT NULL;
    UPDATE public.vehicles SET year = NULL WHERE id = '${READY_VEHICLE}';
    ALTER TABLE public.vehicles ENABLE TRIGGER check_vehicle_year;
  `);
  const yearNull = asService(`SELECT public.driver_job_eligibility('${READY_DRIVER}'::uuid, '${READY_VEHICLE}'::uuid, NULL) ->> 'commercial_standards_ready';`);
  psql(`
    ALTER TABLE public.vehicles DISABLE TRIGGER check_vehicle_year;
    UPDATE public.vehicles SET year = 2024 WHERE id = '${READY_VEHICLE}';
    ALTER TABLE public.vehicles ALTER COLUMN year SET NOT NULL;
    ALTER TABLE public.vehicles ENABLE TRIGGER check_vehicle_year;
  `);
  record("vehicle year NULL does not pass commercial standards", yearNull === "false", yearNull);

  psql(`UPDATE public.drivers SET profile_photo_status = 'approved', profile_photo_url = NULL WHERE id = '${READY_DRIVER}';`);
  const photoMissing = asService(`SELECT public.driver_job_eligibility('${READY_DRIVER}'::uuid, '${READY_VEHICLE}'::uuid, NULL) ->> 'job_eligibility';`);
  psql(`UPDATE public.drivers SET profile_photo_url = NULLIF('${originalPhotoUrl.replace(/'/g, "''")}', ''), profile_photo_status = 'approved' WHERE id = '${READY_DRIVER}';`);
  record("approved profile photo without a file is not Ready", photoMissing === "Restricted", photoMissing);

  const catalogue = asService(`SELECT public.driver_job_eligibility('${READY_DRIVER}'::uuid, '${READY_VEHICLE}'::uuid, NULL) ->> 'ok';`);
  record("catalogue match without leg_id can still be Ready", catalogue === "true", catalogue);

  const lifecycleLeg = "c6f77777-7777-4777-8777-777777777777";
  insertPendingLeg(lifecycleLeg, "b6f77777-7777-4777-8777-777777777777", "test-model", "saloon", 28);
  asDriver(`SELECT public.driver_accept_job('${lifecycleLeg}'::uuid, '${READY_DRIVER}'::uuid);`);
  const statusUpdate = asDriver(`SELECT public.driver_update_job_status('${lifecycleLeg}'::uuid, 'EN_ROUTE');`);
  const statusAudit = psql(`
    SELECT pg_typeof(entity_id)::text || '|' || entity_id::text || '|' || action
    FROM audit_logs
    WHERE entity_id = '${lifecycleLeg}'::uuid AND action = 'booking_status_updated'
    ORDER BY created_at DESC
    LIMIT 1;
  `);
  record(
    "booking status update writes a native UUID audit row",
    statusUpdate.includes('"success": true') && statusAudit.startsWith("uuid|") && statusAudit.includes(lifecycleLeg),
    `${statusUpdate} / ${statusAudit}`
  );

  asDriver(`SELECT public.driver_update_job_status('${lifecycleLeg}'::uuid, 'ARRIVED');`);
  asDriver(`SELECT public.driver_update_job_status('${lifecycleLeg}'::uuid, 'ONBOARD');`);
  const completed = asDriver(`SELECT public.driver_update_job_status('${lifecycleLeg}'::uuid, 'COMPLETED');`);
  const completedAudit = psql(`
    SELECT pg_typeof(entity_id)::text || '|' || count(*)::text
    FROM audit_logs
    WHERE entity_id = '${lifecycleLeg}'::uuid AND action = 'booking_completed'
    GROUP BY pg_typeof(entity_id);
  `);
  record(
    "completed status writes a native UUID audit row",
    completed.includes('"success": true') && completedAudit === "uuid|1",
    `${completed} / ${completedAudit}`
  );

  const incidentCreateLeg = "c6f88888-8888-4888-8888-888888888888";
  insertPendingLeg(incidentCreateLeg, "b6f88888-8888-4888-8888-888888888888", "test-model", "saloon", 32);
  asService(`
    SELECT public.record_job_eligibility_incident(
      '${incidentCreateLeg}'::uuid,
      '${READY_DRIVER}'::uuid,
      '${READY_VEHICLE}'::uuid,
      'EN_ROUTE',
      'pre_pickup',
      '{"ok":false,"reasons":[{"code":"TEST"}]}'::jsonb
    );
  `);
  const createdIncident = psql(`SELECT count(*) FROM job_eligibility_incidents WHERE booking_leg_id = '${incidentCreateLeg}' AND resolved_at IS NULL;`);
  const createdAudit = psql(`
    SELECT pg_typeof(entity_id)::text || '|' || entity_id::text
    FROM audit_logs
    WHERE entity_id = '${incidentCreateLeg}'::uuid AND action = 'job_eligibility_incident'
    LIMIT 1;
  `);
  record(
    "incident creation writes a native UUID audit row",
    createdIncident === "1" && createdAudit === `uuid|${incidentCreateLeg}`,
    `${createdIncident} / ${createdAudit}`
  );
  closeLeg(incidentCreateLeg);

  const incidentId = "f6f11111-1111-4111-8111-111111111111";
  psql(`
    INSERT INTO public.job_eligibility_incidents (
      id, booking_leg_id, driver_id, vehicle_id, attempted_status, trip_phase, organization_id, status, incident_reason
    ) VALUES (
      '${incidentId}', '${oneVehicleLeg}', '${READY_DRIVER}', '${READY_VEHICLE}', 'EN_ROUTE', 'incident_resolve', '${ORG}', 'open', 'TEST'
    );
  `);

  const driverDenied = asDriver(
    `SELECT public.resolve_job_eligibility_incident('${incidentId}'::uuid, 'driver retry', '${ORG}'::uuid, '${READY_AUTH}'::uuid, 'Driver');`
  );
  record("authenticated driver cannot resolve incidents", driverDenied.includes("Staff authorization is required"), driverDenied);

  const missingStaff = asService(
    `SELECT public.resolve_job_eligibility_incident('${incidentId}'::uuid, 'missing staff', '${ORG}'::uuid, NULL, 'Staff');`
  );
  record("missing staff id fails closed", missingStaff.includes("Staff authorization is required"), missingStaff);

  const postgresIdentity = asPostgresNoJwt(
    `SELECT public.resolve_job_eligibility_incident('${incidentId}'::uuid, 'postgres identity', '${ORG}'::uuid, '${STAFF_USER}'::uuid, 'Staff');`
  );
  const currentUserName = psql("SELECT current_user;");
  record(
    "current_user is not used as staff identity",
    currentUserName === "postgres" && postgresIdentity.includes("Staff authorization is required"),
    `${currentUserName} / ${postgresIdentity}`
  );

  const staffAuthIncident = "f6f33333-3333-4333-8333-333333333333";
  psql(`
    INSERT INTO public.job_eligibility_incidents (
      id, booking_leg_id, driver_id, vehicle_id, attempted_status, trip_phase, organization_id, status, incident_reason
    ) VALUES (
      '${staffAuthIncident}', '${lifecycleLeg}', '${READY_DRIVER}', '${READY_VEHICLE}', 'EN_ROUTE', 'staff_auth', '${ORG}', 'open', 'TEST'
    );
  `);
  const authenticatedStaff = asStaff(
    `SELECT public.resolve_job_eligibility_incident('${staffAuthIncident}'::uuid, 'staff jwt', '${ORG}'::uuid, '${STAFF_USER}'::uuid, 'Staff');`
  );
  const staffResolvedBy = psql(`SELECT resolved_by FROM job_eligibility_incidents WHERE id = '${staffAuthIncident}';`);
  record(
    "authenticated staff via auth.uid() can resolve",
    authenticatedStaff.includes('"ok": true') && staffResolvedBy === STAFF_USER,
    `${authenticatedStaff} / ${staffResolvedBy}`
  );

  const wrongOrg = asService(
    `SELECT public.resolve_job_eligibility_incident('${incidentId}'::uuid, 'wrong org', '${otherOrg}'::uuid, '${OTHER_STAFF}'::uuid, 'Other');`
  );
  record("organization isolation blocks foreign staff resolution", wrongOrg.includes("Incident not found") || wrongOrg.includes("Staff authorization is required"), wrongOrg);

  psql(`
    CREATE OR REPLACE FUNCTION public.phase6f_fail_incident_audit() RETURNS trigger LANGUAGE plpgsql AS $$
    BEGIN
      IF NEW.action = 'job_eligibility_incident_resolved' THEN
        RAISE EXCEPTION 'forced audit failure';
      END IF;
      RETURN NEW;
    END;
    $$;
    DROP TRIGGER IF EXISTS phase6f_fail_incident_audit ON public.audit_logs;
    CREATE TRIGGER phase6f_fail_incident_audit BEFORE INSERT ON public.audit_logs
    FOR EACH ROW EXECUTE FUNCTION public.phase6f_fail_incident_audit();
  `);
  let auditFailed = false;
  try {
    asService(`SELECT public.resolve_job_eligibility_incident('${incidentId}'::uuid, 'should roll back', '${ORG}'::uuid, '${STAFF_USER}'::uuid, 'Staff');`);
  } catch {
    auditFailed = true;
  }
  const stillOpen = psql(`SELECT resolved_at IS NULL FROM job_eligibility_incidents WHERE id = '${incidentId}';`);
  psql(`
    DROP TRIGGER IF EXISTS phase6f_fail_incident_audit ON public.audit_logs;
    DROP FUNCTION IF EXISTS public.phase6f_fail_incident_audit();
  `);
  record("audit failure leaves the incident unresolved", auditFailed && stillOpen === "t", stillOpen);

  const first = asService(`SELECT public.resolve_job_eligibility_incident('${incidentId}'::uuid, 'resolved once', '${ORG}'::uuid, '${STAFF_USER}'::uuid, 'Staff');`);
  const second = asService(`SELECT public.resolve_job_eligibility_incident('${incidentId}'::uuid, 'resolved twice', '${ORG}'::uuid, '${STAFF_USER}'::uuid, 'Staff');`);
  const auditCount = psql(`SELECT count(*) FROM audit_logs WHERE action = 'job_eligibility_incident_resolved' AND new_value ->> 'incident_id' = '${incidentId}';`);
  record("incident resolution writes one audit row", first.includes('"ok": true') && auditCount === "1", auditCount);
  record("idempotent retry does not duplicate audit", second.includes('"idempotent": true') && auditCount === "1", second);

  const concurrentId = "f6f22222-2222-4222-8222-222222222222";
  psql(`
    INSERT INTO public.job_eligibility_incidents (
      id, booking_leg_id, driver_id, vehicle_id, attempted_status, trip_phase, organization_id, status, incident_reason
    ) VALUES (
      '${concurrentId}', '${twoLeg}', '${READY_DRIVER}', '${READY_VEHICLE}', 'ARRIVED', 'concurrent_resolve', '${ORG}', 'open', 'TEST'
    );
  `);
  const resolveSql = `
    SELECT set_config('request.jwt.claim.role', 'service_role', true);
    SELECT public.resolve_job_eligibility_incident('${concurrentId}'::uuid, 'concurrent', '${ORG}'::uuid, '${STAFF_USER}'::uuid, 'Staff');
  `;
  await Promise.all([runConcurrent(resolveSql), runConcurrent(resolveSql)]);
  const concurrentAudit = psql(`SELECT count(*) FROM audit_logs WHERE action = 'job_eligibility_incident_resolved' AND new_value ->> 'incident_id' = '${concurrentId}';`);
  record("concurrent resolution writes a single audit row", concurrentAudit === "1", concurrentAudit);

  cleanup();

  const failed = results.filter((item) => !item.ok);
  console.log(`SUMMARY ${results.length - failed.length}/${results.length} passed`);
  if (failed.length) process.exit(1);
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : "targeted corrections failed");
  process.exit(1);
});
