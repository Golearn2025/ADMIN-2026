import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getCurrentOrg } from "@/lib/auth/org";
import { getUserRole } from "@/lib/auth/roles";
import { enrichDriversList } from "@/lib/features/drivers/enrichDriversList";
import { getDriverAccountStatus } from "@/lib/features/drivers/account-status";
import {
  authorityFilterBucket,
  buildDocumentSummary,
  buildEligibilityDisplay,
  displayAuthority,
  normalizeDriverLevel,
} from "@/lib/features/drivers/fleet-table";
import {
  countDriverList,
  driverMatchesSearch,
  parseDriverListDirection,
  parsePageSize,
  sortDriversForList,
  type DriverListDirection,
  type DriverListQuery,
  type DriverListSort,
} from "@/lib/features/drivers/list-query";
import type { Driver } from "@/lib/features/drivers/drivers.types";
import { loadFleetDriverStatuses } from "@/lib/compliance/fleet-driver-status";
import { londonTodayIso } from "@/lib/utils/uk-date";
import { VEHICLE_CATEGORY_LABELS, VEHICLE_MODEL_LABELS } from "@/lib/vehicles/catalog";

const PRIMARY_FILTERS = new Set([
  "all",
  "pending",
  "approved",
  "incomplete",
  "suspended",
  "inactive",
  "active_ready",
  "active_not_ready",
]);
const DRIVER_LIST_SORTS: readonly DriverListSort[] = [
  "name",
  "registration",
  "authority",
  "account",
  "documents",
  "eligibility",
  "activity",
];

function parseDriverListSort(value: string): DriverListSort {
  for (const sort of DRIVER_LIST_SORTS) {
    if (sort === value) return sort;
  }
  return "name";
}

type AdminDriverListRequest = {
  page: number;
  pageSize: ReturnType<typeof parsePageSize>;
  search: string;
  filter: DriverListQuery["filter"];
  category: string[];
  make: string[];
  model: string[];
  color: string[];
  year: number[];
  eligibility: string;
  compliance: string;
  documents: string;
  authority: string;
  vehicleClass: string;
  level: string;
  electric: string;
  online: string;
  jobs: string;
  reviews: string;
  sort: DriverListSort;
  direction: DriverListDirection;
};

function csv(value: string | null): string[] {
  return (value || "")
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
}

type VehicleRow = {
  id: string;
  driver_id: string | null;
  make: string | null;
  model: string | null;
  model_id: string | null;
  year: number | null;
  license_plate: string | null;
  status: string | null;
  color_id: string | null;
  category_id: string | null;
};

function pickPrimaryVehicle(rows: VehicleRow[]) {
  return rows.slice().sort((left, right) => {
    const leftActive = left.status === "active" || left.status === "approved" ? 0 : 1;
    const rightActive = right.status === "active" || right.status === "approved" ? 0 : 1;
    if (leftActive !== rightActive) return leftActive - rightActive;
    return left.id.localeCompare(right.id);
  })[0];
}

export async function GET(request: NextRequest) {
  try {
    const role = await getUserRole();
    if (!role.hasAccess) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const currentOrgId = await getCurrentOrg(supabase, user.id);
    const params = request.nextUrl.searchParams;
    const filterParam = params.get("filter") || "all";
    const sortParam = params.get("sort") || "name";
    const query: AdminDriverListRequest = {
      page: Math.max(1, Number(params.get("page") || "1") || 1),
      pageSize: parsePageSize(params.get("pageSize")),
      search: (params.get("search") || "").trim(),
      filter: PRIMARY_FILTERS.has(filterParam) ? (filterParam as DriverListQuery["filter"]) : "all",
      category: csv(params.get("category")),
      make: csv(params.get("make")),
      model: csv(params.get("model")),
      color: csv(params.get("color")),
      year: csv(params.get("year")).map(Number).filter((value) => Number.isFinite(value)),
      eligibility: params.get("eligibility") || "all",
      compliance: params.get("compliance") || "all",
      documents: params.get("documents") || "all",
      authority: params.get("authority") || "all",
      vehicleClass: params.get("vehicleClass") || "all",
      level: params.get("level") || "all",
      electric: params.get("electric") || "all",
      online: params.get("online") || "all",
      jobs: params.get("jobs") || "all",
      reviews: params.get("reviews") || "all",
      sort: parseDriverListSort(sortParam),
      direction: parseDriverListDirection(params.get("direction")),
    };

    let driversQuery = supabase.from("admin_drivers_list_v4").select("*");
    if (role.isSuperAdmin) {
      if (currentOrgId) driversQuery = driversQuery.eq("organization_id", currentOrgId);
    } else if (!currentOrgId) {
      return NextResponse.json({ error: "No organization context found" }, { status: 400 });
    } else {
      driversQuery = driversQuery.eq("organization_id", currentOrgId);
    }

    const { data: rawDrivers, error } = await driversQuery;
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });

    const drivers = enrichDriversList(rawDrivers ?? []);
    const driverIds = drivers.map((driver) => driver.id);

    const extraSelect = await supabase
      .from("drivers")
      .select("id, last_online_at, last_device_login_at, driver_code, chauffeur_level")
      .in("id", driverIds.length ? driverIds : ["00000000-0000-0000-0000-000000000000"]);
    const extraFallback = extraSelect.error
      ? await supabase
          .from("drivers")
          .select("id, last_online_at, last_device_login_at")
          .in("id", driverIds.length ? driverIds : ["00000000-0000-0000-0000-000000000000"])
      : extraSelect;
    const extraRows = extraFallback.data;
    const driverCodeAvailable = !extraSelect.error;
    const driverLevelAvailable = !extraSelect.error;

    const [
      { data: vehicles },
      { data: driverDocs },
      { data: colors },
      { data: categories },
      { data: models },
      { data: catalog },
      { data: registerRows },
      { data: jobs },
      { data: filterRows },
      { data: ocrRows },
    ] = await Promise.all([
      driverIds.length
        ? supabase
            .from("vehicles")
            .select("id, driver_id, make, model, model_id, year, license_plate, status, color_id, category_id")
            .in("driver_id", driverIds)
            .is("deleted_at", null)
        : Promise.resolve({ data: [] }),
      driverIds.length
        ? supabase
            .from("driver_documents")
            .select("driver_id, document_type, status, expiry_date, issuing_authority, licence_number")
            .in("driver_id", driverIds)
        : Promise.resolve({ data: [] }),
      supabase.from("vehicle_colors").select("id, name"),
      supabase.from("vehicle_categories").select("id, name"),
      supabase.from("vehicle_models").select("id, name, is_electric"),
      supabase.from("vehicle_model_catalog").select("id, label"),
      supabase
        .from("admin_vehicle_register_v1")
        .select("vehicle_id, driver_id, mot_exempt, mot_operator_due, mot_certificate_expiry, mot_expiry"),
      driverIds.length
        ? supabase.from("driver_jobs_completed_v1").select("driver_id").in("driver_id", driverIds)
        : Promise.resolve({ data: [] }),
      supabase.from("admin_driver_vehicle_filter_v1").select("driver_id, category, make, color, year"),
      driverIds.length
        ? supabase
            .from("document_ocr_jobs")
            .select("driver_id, status")
            .in("driver_id", driverIds)
            .in("status", ["failed", "processing"])
        : Promise.resolve({ data: [] }),
    ]);

    const vehicleIds = ((vehicles ?? []) as VehicleRow[]).map((row) => row.id);
    const { data: vehicleDocs } = vehicleIds.length
      ? await supabase
          .from("vehicle_documents")
          .select("vehicle_id, document_type, status, expiry_date, issuing_authority")
          .in("vehicle_id", vehicleIds)
      : { data: [] };

    const vehiclesByDriver = new Map<string, VehicleRow[]>();
    for (const row of (vehicles ?? []) as VehicleRow[]) {
      if (!row.driver_id) continue;
      const list = vehiclesByDriver.get(row.driver_id) || [];
      list.push(row);
      vehiclesByDriver.set(row.driver_id, list);
    }
    const colorById = new Map((colors ?? []).map((row) => [row.id, row.name as string]));
    const categoryById = new Map((categories ?? []).map((row) => [row.id, row.name as string]));
    const modelById = new Map(
      (models ?? []).map((row) => [row.id as string, { name: row.name as string, electric: row.is_electric === true }])
    );
    const catalogById = new Map((catalog ?? []).map((row) => [row.id as string, row.label as string]));
    const motByVehicle = new Map(
      (registerRows ?? []).map((row) => [
        row.vehicle_id as string,
        {
          exempt: row.mot_exempt === true,
          due: (row.mot_operator_due || null) as string | null,
          operatorDue: (row.mot_operator_due || null) as string | null,
          certificateExpiry: (row.mot_certificate_expiry || row.mot_expiry || null) as string | null,
        },
      ])
    );
    const extraByDriver = new Map(
      (extraRows ?? []).map((row) => [
        row.id as string,
        row as {
          last_online_at?: string | null;
          last_device_login_at?: string | null;
          driver_code?: string | null;
          chauffeur_level?: string | null;
        },
      ])
    );
    const driverDocsByDriver = new Map<string, typeof driverDocs>();
    for (const row of driverDocs ?? []) {
      if (!row.driver_id) continue;
      const list = driverDocsByDriver.get(row.driver_id) || [];
      list.push(row);
      driverDocsByDriver.set(row.driver_id, list);
    }
    const vehicleDocsByVehicle = new Map<string, typeof vehicleDocs>();
    for (const row of vehicleDocs ?? []) {
      if (!row.vehicle_id) continue;
      const list = vehicleDocsByVehicle.get(row.vehicle_id) || [];
      list.push(row);
      vehicleDocsByVehicle.set(row.vehicle_id, list);
    }
    const jobsByDriver = new Map<string, number>();
    for (const row of jobs ?? []) {
      if (!row.driver_id) continue;
      jobsByDriver.set(row.driver_id, (jobsByDriver.get(row.driver_id) || 0) + 1);
    }
    const ocrByDriver = new Map<string, number>();
    for (const row of ocrRows ?? []) {
      if (!row.driver_id) continue;
      ocrByDriver.set(row.driver_id, (ocrByDriver.get(row.driver_id) || 0) + 1);
    }

    const fleetStatuses = await loadFleetDriverStatuses({ allowStale: true });
    const fleetByDriver = new Map(fleetStatuses.map((row) => [row.driverId, row]));

    const enriched = drivers.map((driver) => {
      const extra = extraByDriver.get(driver.id);
      const driverVehicles = vehiclesByDriver.get(driver.id) || [];
      const vehicle = driverVehicles.length ? pickPrimaryVehicle(driverVehicles) : null;
      const docs = driverDocsByDriver.get(driver.id) || [];
      const licence =
        docs.find((doc) => doc.document_type === "pco_licence") ||
        docs.find((doc) => doc.document_type === "driving_licence");
      const vehicleDocRows = vehicle ? vehicleDocsByVehicle.get(vehicle.id) || [] : [];
      const vehicleLicence = vehicleDocRows.find((doc) => doc.document_type === "phv_licence");
      const mot = vehicle ? motByVehicle.get(vehicle.id) : undefined;
      const sqlExempt = fleetByDriver.get(driver.id)?.motExempt ?? mot?.exempt === true;
      const catalogModel = vehicle?.model_id
        ? VEHICLE_MODEL_LABELS[vehicle.model_id] ||
          modelById.get(vehicle.model_id)?.name ||
          catalogById.get(vehicle.model_id) ||
          null
        : null;
      const textModel = [vehicle?.make, vehicle?.model].filter(Boolean).join(" ") || null;
      const drivingLicence = docs.find((doc) => doc.document_type === "driving_licence");
      const identitySatisfiedByLicence =
        Boolean(drivingLicence?.status === "approved") &&
        !(drivingLicence?.expiry_date && drivingLicence.expiry_date < londonTodayIso());
      const summary = buildDocumentSummary({
        driverDocs: docs,
        vehicleDocs: vehicleDocRows,
        motExempt: sqlExempt,
        motComplianceDue: sqlExempt ? null : mot?.operatorDue || null,
        identitySatisfiedByLicence,
        profilePhotoStatus: driver.profile_photo_status,
        ocrIssueCount: ocrByDriver.get(driver.id) || 0,
      });
      const next: Driver = {
        ...driver,
        has_vehicle: driverVehicles.length > 0,
        extra_vehicle_count: Math.max(0, driverVehicles.length - 1),
        vehicle_make: vehicle?.make ?? null,
        vehicle_model: vehicle?.model ?? null,
        vehicle_model_id: vehicle?.model_id ?? null,
        vehicle_model_label: catalogModel || textModel,
        vehicle_is_electric: vehicle?.model_id ? modelById.get(vehicle.model_id)?.electric === true : false,
        vehicle_year: vehicle?.year ?? null,
        vehicle_color: vehicle?.color_id ? colorById.get(vehicle.color_id) || vehicle.color_id : null,
        vehicle_registration: vehicle?.license_plate ?? null,
        vehicle_class: vehicle?.category_id
          ? categoryById.get(vehicle.category_id) || VEHICLE_CATEGORY_LABELS[vehicle.category_id] || vehicle.category_id
          : null,
        driver_authority: fleetByDriver.has(driver.id) ? fleetByDriver.get(driver.id)!.driverAuthority : displayAuthority(licence?.issuing_authority),
        vehicle_authority: fleetByDriver.has(driver.id) ? fleetByDriver.get(driver.id)!.vehicleAuthority : displayAuthority(vehicleLicence?.issuing_authority),
        licensing_authority: fleetByDriver.has(driver.id) ? fleetByDriver.get(driver.id)!.driverAuthority : displayAuthority(licence?.issuing_authority),
        licence_number: licence?.licence_number ?? null,
        completed_jobs: jobsByDriver.get(driver.id) ?? 0,
        last_online_at: extra?.last_online_at ?? driver.last_online_at ?? null,
        last_device_login_at: extra?.last_device_login_at ?? null,
        driver_code: extra?.driver_code ?? null,
        chauffeur_level: extra?.chauffeur_level ?? null,
        mot_exempt: sqlExempt,
        mot_operator_due: sqlExempt ? null : mot?.operatorDue ?? null,
        mot_certificate_expiry: mot?.certificateExpiry ?? null,
        ...summary,
        ...fleetByDriver.get(driver.id)?.dossierSummary,
      };
      const fleet = fleetByDriver.get(driver.id);
      const display = buildEligibilityDisplay({
        ...next,
        fleet_currently_compliant: fleet?.currentlyCompliant,
        fleet_activation_ready: fleet?.activationReady,
        fleet_identity_reviewed: fleet?.identityReviewed,
        fleet_officially_verified: fleet?.officiallyVerified,
        fleet_documents_approved: fleet?.documentsApproved,
        fleet_next_action: fleet?.nextAction,
        fleet_restriction_reasons: fleet?.restrictionReasons,
        fleet_job_eligibility: fleet?.jobEligibility,
        fleet_compliance_status: fleet?.complianceStatus,
        fleet_account_status: fleet?.accountStatus,
        fleet_assessment_accepted: fleet?.assessmentAccepted,
        fleet_lifecycle: fleet?.lifecycleCategory,
        fleet_needs_attention: fleet?.needsAttention,
        fleet_needs_attention_reasons: fleet?.needsAttentionReasons,
        fleet_remaining_blockers: fleet?.remainingOperationalBlockers,
      });
      return {
        ...next,
        ...display,
        can_receive_jobs: fleet?.jobEligibility === "Ready",
        fleet_currently_compliant: fleet?.currentlyCompliant,
        fleet_activation_ready: fleet?.activationReady,
        fleet_identity_reviewed: fleet?.identityReviewed,
        fleet_officially_verified: fleet?.officiallyVerified,
        fleet_documents_approved: fleet?.documentsApproved,
        fleet_next_action: fleet?.nextAction,
        fleet_restriction_reasons: fleet?.restrictionReasons,
        fleet_job_eligibility: fleet?.jobEligibility,
        fleet_compliance_status: fleet?.complianceStatus,
        fleet_account_status: fleet?.accountStatus,
        fleet_assessment_accepted: fleet?.assessmentAccepted,
        fleet_lifecycle: fleet?.lifecycleCategory,
        fleet_needs_attention: fleet?.needsAttention,
        fleet_needs_attention_reasons: fleet?.needsAttentionReasons,
        fleet_remaining_blockers: fleet?.remainingOperationalBlockers,
      };
    });

    const advancedNeeded =
      query.category.length || query.make.length || query.color.length || query.year.length;
    const advancedDriverIds = advancedNeeded
      ? new Set(
          (filterRows ?? [])
            .filter((row) => {
              if (query.category.length && !query.category.includes(row.category)) return false;
              if (query.make.length && !query.make.includes(row.make)) return false;
              if (query.color.length && !query.color.includes(row.color)) return false;
              if (query.year.length && !query.year.includes(row.year)) return false;
              return Boolean(row.driver_id);
            })
            .map((row) => row.driver_id as string)
        )
      : null;

    const searched = enriched.filter((driver) => {
      if (advancedDriverIds && !advancedDriverIds.has(driver.id)) return false;
      if (!driverMatchesSearch(driver, query.search)) return false;
      if (query.eligibility === "ready" && driver.eligibility_label !== "Ready") return false;
      if (query.eligibility === "restricted" && driver.eligibility_label !== "Restricted") return false;
      if (query.eligibility === "not_eligible" && driver.eligibility_label !== "Not Eligible") return false;
      if (
        query.eligibility === "cannot_work" &&
        (driver.eligibility_label === "Ready" || driver.eligibility_label === "Needs Verification")
      ) {
        return false;
      }
      if (query.eligibility === "needs_verification" && driver.eligibility_label !== "Needs Verification") {
        return false;
      }
      if (query.compliance !== "all" && driver.fleet_compliance_status !== query.compliance) return false;
      if (query.documents === "complete" && ((driver.documents_missing_count || 0) > 0 || (driver.documents_expired_count || 0) > 0 || (driver.documents_pending_count || 0) > 0 || (driver.documents_rejected_count || 0) > 0)) {
        return false;
      }
      if (query.documents === "missing" && !(driver.documents_missing_count || 0)) return false;
      if (query.documents === "expired" && !(driver.documents_expired_count || 0)) return false;
      if (query.documents === "expiring" && !(driver.documents_expiring_count || 0)) return false;
      if (query.documents === "pending" && !(driver.documents_pending_count || 0)) return false;
      if (query.authority !== "all") {
        const bucket = authorityFilterBucket(driver.driver_authority || driver.vehicle_authority);
        if (bucket !== query.authority) return false;
      }
      if (query.vehicleClass !== "all" && driver.vehicle_class !== query.vehicleClass) return false;
      if (query.model.length && !query.model.includes(driver.vehicle_model_label || "")) return false;
      if (query.electric === "yes" && driver.vehicle_is_electric !== true) return false;
      if (query.electric === "no" && driver.vehicle_is_electric === true) return false;
      if (query.level !== "all" && normalizeDriverLevel(driver.chauffeur_level) !== query.level) return false;
      if (query.online === "online" && driver.online_status !== "online") return false;
      if (query.online === "offline" && driver.online_status === "online") return false;
      if (query.jobs === "none" && (driver.completed_jobs || 0) > 0) return false;
      if (query.jobs === "has" && !(driver.completed_jobs || 0)) return false;
      if (query.reviews === "with" && !(driver.rating_count || 0)) return false;
      if (query.reviews === "without" && (driver.rating_count || 0) > 0) return false;
      return true;
    });

    const counts = countDriverList(searched);
    const lifecycleFilter: Record<string, NonNullable<Driver["fleet_lifecycle"]>> = {
      active_ready: "active_ready",
      active_not_ready: "active_not_ready",
      pending: "pending_approval",
      incomplete: "incomplete",
      inactive: "inactive",
      suspended: "suspended",
    };
    const primaryFiltered =
      query.filter === "all"
        ? searched
        : lifecycleFilter[query.filter]
          ? searched.filter((driver) =>
              driver.fleet_lifecycle
                ? driver.fleet_lifecycle === lifecycleFilter[query.filter]
                : query.filter === "active_ready"
                  ? (driver.fleet_job_eligibility || driver.eligibility_label) === "Ready" && getDriverAccountStatus(driver) === "approved"
                  : query.filter === "active_not_ready"
                    ? getDriverAccountStatus(driver) === "approved" && (driver.fleet_job_eligibility || driver.eligibility_label) !== "Ready"
                    : getDriverAccountStatus(driver) === query.filter
            )
          : searched.filter((driver) => getDriverAccountStatus(driver) === query.filter);
    const sorted = sortDriversForList(primaryFiltered, query.filter, query.sort, query.direction);
    const total = sorted.length;
    const totalPages = Math.max(1, Math.ceil(total / query.pageSize) || 1);
    const page = Math.min(query.page, totalPages);
    const start = (page - 1) * query.pageSize;
    const modelOptions = [...new Set(enriched.map((driver) => driver.vehicle_model_label).filter(Boolean))].sort();

    return NextResponse.json({
      drivers: sorted.slice(start, start + query.pageSize),
      orderedIds: sorted.map((driver) => driver.id),
      total,
      fleetTotal: drivers.length,
      page,
      pageSize: query.pageSize,
      totalPages,
      counts,
      vehicleClasses: [...new Set(enriched.map((driver) => driver.vehicle_class).filter(Boolean))].sort(),
      vehicleModels: modelOptions,
      features: {
        driverCode: driverCodeAvailable,
        driverLevel: driverLevelAvailable,
      },
    });
  } catch (error) {
    console.error("Drivers list API error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
