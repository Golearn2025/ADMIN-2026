import type { ComplianceStaff } from "../auth";
import { reportById } from "./catalog";
import { inDateRange, resolveDateRange } from "./filters";
import { rangeFor, sanitizeSearch } from "../list";
import {
  TFL_WEEKLY_DRIVER_CSV_HEADERS,
  TFL_WEEKLY_VEHICLE_CSV_HEADERS,
} from "./csv";

export type ReportQuery = {
  reportId: string;
  page: number;
  pageSize: number;
  q: string;
  preset?: string | null;
  from?: string | null;
  to?: string | null;
  status?: string | null;
  authority?: string | null;
  driverId?: string | null;
  vehicleId?: string | null;
};

type ReportResult = {
  title: string;
  generatedAt: string;
  period: { preset: string; from: string | null; to: string | null };
  headers: string[];
  keys: string[];
  rows: Array<Record<string, unknown>>;
  total: number;
  page: number;
  pageSize: number;
  officialCsv?: { headers: readonly string[]; rows: string[][] };
};

function text(value: unknown) {
  if (value == null || value === "") return "";
  if (typeof value === "boolean") return value ? "Yes" : "No";
  return String(value);
}

function pick(row: Record<string, unknown>, keys: string[]) {
  const out: Record<string, unknown> = {};
  for (const key of keys) out[key] = row[key] ?? null;
  return out;
}

async function loadView(
  staff: ComplianceStaff,
  view: string,
  query: ReportQuery,
  searchColumns: string[],
  extra?: (builder: any) => any
) {
  const { from, to } = rangeFor(query.page, query.pageSize);
  let builder = staff.supabase
    .from(view)
    .select("*", { count: "exact" })
    .eq("organization_id", staff.organizationId);
  if (extra) builder = extra(builder);
  const q = sanitizeSearch(query.q);
  if (q && searchColumns.length) {
    builder = builder.or(searchColumns.map((column) => `${column}.ilike.%${q}%`).join(","));
  }
  const fetchAll = query.pageSize >= 1000;
  const { data, error, count } = fetchAll ? await builder.limit(5000) : await builder.range(from, to);
  if (error) throw new Error(error.message);
  return { rows: (data || []) as Array<Record<string, unknown>>, total: count || 0 };
}

function paginateRows(rows: Array<Record<string, unknown>>, query: ReportQuery) {
  const from = (query.page - 1) * query.pageSize;
  return {
    rows: rows.slice(from, from + query.pageSize),
    total: rows.length,
  };
}

export async function runReport(staff: ComplianceStaff, query: ReportQuery): Promise<ReportResult> {
  const definition = reportById(query.reportId);
  if (!definition) throw new Error("Unknown report");
  const period = resolveDateRange(query);
  const generatedAt = new Date().toISOString();

  const finish = (
    headers: string[],
    keys: string[],
    rows: Array<Record<string, unknown>>,
    total: number,
    officialCsv?: ReportResult["officialCsv"]
  ): ReportResult => ({
    title: definition.title,
    generatedAt,
    period,
    headers,
    keys,
    rows: rows.map((row) => pick(row, keys)),
    total,
    page: query.page,
    pageSize: query.pageSize,
    officialCsv,
  });

  if (query.reportId === "driver-register" || query.reportId === "tfl-weekly-drivers" || query.reportId === "drivers-by-authority") {
    const loaded = await loadView(staff, "admin_driver_register_v1", query, [
      "driver_name",
      "phv_licence_number",
      "call_sign",
      "surname",
    ], (builder) => {
      if (query.authority && query.authority !== "all") {
        return builder.ilike("phv_issuing_authority", `%${query.authority}%`);
      }
      return builder;
    });
    if (query.reportId === "tfl-weekly-drivers") {
      const csvRows = loaded.rows.map((row) => [
        text(row.phv_licence_number),
        text(row.first_and_middle_names),
        text(row.surname),
      ]);
      return finish(
        ["Private Hire Licence Number", "Forename", "Surname", "Missing"],
        ["phv_licence_number", "first_and_middle_names", "surname", "missing"],
        loaded.rows.map((row) => ({
          ...row,
          missing: [row.phv_licence_number, row.first_and_middle_names, row.surname].some((value) => !value)
            ? "Yes"
            : "No",
        })),
        loaded.total,
        { headers: TFL_WEEKLY_DRIVER_CSV_HEADERS, rows: csvRows }
      );
    }
    return finish(
      ["Surname", "First names", "PHV licence", "Authority", "Call sign", "Available from", "Left", "DVLA licence"],
      ["surname", "first_and_middle_names", "phv_licence_number", "phv_issuing_authority", "call_sign", "date_first_available", "date_of_leaving", "dvla_licence_number"],
      loaded.rows,
      loaded.total
    );
  }

  if (query.reportId === "vehicle-register" || query.reportId === "tfl-weekly-vehicles" || query.reportId.startsWith("vehicles-") || query.reportId === "all-vehicles") {
    const loaded = await loadView(
      staff,
      "admin_vehicle_register_v1",
      query.reportId === "vehicles-expired-docs" ? { ...query, page: 1, pageSize: 1000 } : query,
      [
      "registration_number",
      "make",
      "model",
      "driver_name",
      "phv_licence_number",
    ], (builder) => {
      if (query.reportId === "vehicles-missing-docs") {
        return builder.or("has_mot_copy.eq.false,has_insurance_copy.eq.false,has_v5c_copy.eq.false");
      }
      return builder;
    });
    let rows = loaded.rows;
    if (query.reportId === "vehicles-expired-docs") {
      const today = new Date().toISOString().slice(0, 10);
      const filtered = rows.filter((row) =>
        [row.mot_expiry, row.insurance_expiry, row.phv_licence_expiry].some(
          (value) => value && String(value).slice(0, 10) < today
        )
      );
      const paged = paginateRows(filtered, query);
      rows = paged.rows;
      loaded.total = paged.total;
    }
    if (query.reportId === "tfl-weekly-vehicles") {
      const csvRows = rows.map((row) => [
        text(row.registration_number),
        text(row.make),
        text(row.phv_licence_number),
      ]);
      return finish(
        ["Vehicle Registration Mark", "Vehicle Make", "Vehicle Licence Number", "Missing"],
        ["registration_number", "make", "phv_licence_number", "missing"],
        rows.map((row) => ({
          ...row,
          missing: [row.registration_number, row.make, row.phv_licence_number].some((value) => !value)
            ? "Yes"
            : "No",
        })),
        loaded.total,
        { headers: TFL_WEEKLY_VEHICLE_CSV_HEADERS, rows: csvRows }
      );
    }
    return finish(
      ["Registration", "Make", "Model", "Keeper", "PHV licence", "Insurance expiry", "MOT test", "MOT certificate", "MOT operator due", "MOT compliance due", "MOT rule", "Driver"],
      ["registration_number", "make", "model", "keeper_name", "phv_licence_number", "insurance_expiry", "mot_test_date", "mot_certificate_expiry", "mot_operator_due", "mot_expiry", "mot_rule", "driver_name"],
      rows,
      loaded.total
    );
  }

  if (query.reportId === "booking-register" || query.reportId === "booking-activity") {
    const loaded = await loadView(staff, "admin_booking_register_v1", { ...query, page: 1, pageSize: 1000 }, [
      "booking_reference",
      "customer_name",
      "driver_full_name",
      "vehicle_registration",
    ]);
    const filtered = loaded.rows.filter((row) =>
      inDateRange(String(row.date_of_journey || row.date_of_booking || ""), period.from, period.to)
    );
    const paged = paginateRows(filtered, query);
    const rows = paged.rows;
    loaded.total = paged.total;
    return finish(
      ["Accepted by", "Booked", "Journey", "Customer", "Phone", "Pickup", "Destination", "Fare pence", "Dispatched by", "Driver", "PHV", "Vehicle", "Subcontract"],
      ["person_accepting_booking", "date_of_booking", "date_of_journey", "customer_name", "telephone_number", "place_of_collection", "main_destination", "fare_quoted_pence", "person_dispatching_booking", "driver_full_name", "driver_phv_licence_number", "vehicle_registration", "subcontract_operator_name"],
      rows,
      loaded.total
    );
  }

  if (query.reportId === "staff-register") {
    const loaded = await loadView(staff, "admin_staff_register_v1", query, ["full_name", "dbs_certificate_number"]);
    return finish(
      ["Entry", "Name", "DOB", "DBS number", "DBS issued", "DBS seen", "Ceased"],
      ["date_of_entry", "full_name", "date_of_birth", "dbs_certificate_number", "dbs_issued_on", "dbs_seen_on", "ceased_on"],
      loaded.rows,
      loaded.total
    );
  }

  if (
    query.reportId === "complaints-register" ||
    query.reportId === "lost-found-register" ||
    query.reportId === "incident-register" ||
    query.reportId === "complaints-analysis" ||
    query.reportId === "lost-found-analysis"
  ) {
    const kinds =
      query.reportId.includes("lost")
        ? ["lost_item", "found_item"]
        : query.reportId.includes("incident")
          ? ["incident"]
          : ["complaint", "compliment"];
    const loaded = await loadView(staff, "admin_ops_cases_v1", query, ["reference", "complainant_name", "details"], (builder) =>
      builder.in("case_kind", kinds)
    );
    const rows = loaded.rows.filter((row) => inDateRange(String(row.created_at || ""), period.from, period.to));
    return finish(
      ["Reference", "Type", "Status", "Received", "Name", "Details", "Handled by"],
      ["reference", "case_kind", "status", "created_at", "complainant_name", "details", "created_by_name"],
      rows,
      loaded.total
    );
  }

  if (query.reportId === "licence-verification") {
    const loaded = await loadView(staff, "admin_licence_verification_v1", query, ["subject_name", "licence_number"], (builder) => {
      if (query.status && query.status !== "all") return builder.eq("verification_state", query.status);
      return builder;
    });
    return finish(
      ["Subject", "Type", "Licence", "Authority", "Compliance due", "MOT test", "MOT certificate", "MOT operator due", "MOT rule", "State", "Last result"],
      ["subject_name", "entity_type", "licence_number", "issuing_authority", "expiry_date", "mot_test_date", "mot_certificate_expiry", "mot_operator_due", "mot_rule", "verification_state", "last_result"],
      loaded.rows,
      loaded.total
    );
  }

  if (query.reportId === "fleet-capacity") {
    const { data, error } = await staff.supabase
      .from("admin_fleet_capacity_v1")
      .select("*")
      .eq("organization_id", staff.organizationId)
      .maybeSingle();
    if (error) throw new Error(error.message);
    const row = (data || {}) as Record<string, unknown>;
    return finish(
      ["Registered drivers", "Approved", "Online", "Eligible", "TfL available vehicles", "Licensed capacity"],
      ["registered_drivers", "approved_drivers", "online_drivers", "eligible_drivers", "tfl_available_vehicles", "licensed_capacity"],
      [row],
      1
    );
  }

  if (query.reportId === "subcontracted-bookings") {
    const loaded = await loadView(staff, "compliance_subcontracted_bookings", query, ["booking_reference", "fulfilling_driver_name"]);
    return finish(
      ["Booking", "Direction", "Driver", "Vehicle", "Responsible company", "Date"],
      ["booking_reference", "direction", "fulfilling_driver_name", "fulfilling_vehicle_registration", "responsible_company", "subcontracted_at"],
      loaded.rows,
      loaded.total
    );
  }

  if (query.reportId === "operator-compliance") {
    const loaded = await loadView(staff, "operator_compliance_items", query, ["title", "item_key"]);
    return finish(
      ["Item", "Status", "Evidence", "Checked"],
      ["title", "status", "evidence_note", "checked_at"],
      loaded.rows,
      loaded.total
    );
  }

  if (query.reportId === "inspection-report") {
    const loaded = await loadView(staff, "operator_inspections", query, ["inspector_name", "findings"]);
    return finish(
      ["Date", "Inspector", "Status", "Findings", "Deadline"],
      ["inspection_on", "inspector_name", "status", "findings", "deadline_on"],
      loaded.rows,
      loaded.total
    );
  }

  if (query.reportId === "weekly-history") {
    const loaded = await loadView(staff, "admin_report_history_v1", query, ["report_type", "status"]);
    return finish(
      ["Type", "From", "To", "Status", "Records", "Generated", "Generated by"],
      ["report_type", "period_from", "period_to", "status", "record_count", "generated_at", "generated_by_name"],
      loaded.rows,
      loaded.total
    );
  }

  if (definition.category === "drivers" || query.reportId === "document-compliance") {
    const eligibleReport = ["eligible-drivers", "ineligible-drivers", "drivers-missing-docs", "document-compliance", "drivers-expired-docs"].includes(query.reportId);
    const loaded = await loadView(
      staff,
      "admin_drivers_list_v4",
      eligibleReport ? { ...query, page: 1, pageSize: 5000 } : query,
      ["first_name", "last_name", "email"],
      (builder) => {
        if (query.reportId === "active-drivers") return builder.eq("is_active", true);
        if (query.reportId === "inactive-drivers") return builder.eq("is_active", false);
        if (query.reportId === "pending-drivers") return builder.eq("is_approved", false);
        if (query.reportId === "approved-drivers") return builder.eq("is_approved", true);
        if (query.reportId === "online-drivers") return builder.eq("online_status", "online");
        if (query.reportId === "drivers-operator-licence") return builder.not("operator_licence_number", "is", null);
        return builder;
      }
    );
    const { loadFleetDriverStatuses } = await import("@/lib/compliance/fleet-driver-status");
    const fleet = await loadFleetDriverStatuses({ allowStale: true });
    const fleetById = new Map(fleet.map((row) => [row.driverId, row]));
    let rows = loaded.rows.map((row) => {
      const status = fleetById.get(String(row.id));
      return {
        ...row,
        first_name: `${text(row.first_name)} ${text(row.last_name)}`.trim(),
        can_receive_jobs: status ? status.jobEligibility === "Ready" : false,
        compliance_status: status?.complianceStatus || row.compliance_status,
        job_eligibility: status?.jobEligibility || "Not Eligible",
      };
    });
    if (query.reportId === "eligible-drivers") rows = rows.filter((row) => row.can_receive_jobs === true);
    if (query.reportId === "ineligible-drivers") rows = rows.filter((row) => row.can_receive_jobs !== true);
    const fleetOf = (row: object) => fleetById.get(String((row as { id?: unknown }).id));
    if (query.reportId === "document-compliance") rows = rows.filter((row) => fleetOf(row)?.complianceStatus !== "Compliant");
    if (query.reportId === "drivers-missing-docs") rows = rows.filter((row) => (fleetOf(row)?.dossierCounts?.missing ?? 0) > 0 || (!fleetOf(row)?.dossierCounts && fleetOf(row)?.complianceStatus !== "Compliant"));
    if (query.reportId === "drivers-expired-docs") rows = rows.filter((row) => (fleetOf(row)?.dossierCounts?.expired ?? 0) > 0 || Boolean(fleetOf(row)?.blockers?.some((item) => item.kind === "expired")));
    const paged = eligibleReport ? paginateRows(rows, query) : { rows, total: loaded.total };
    return finish(
      ["Driver", "Email", "Active", "Approved", "Eligible", "Compliance", "Operator licence"],
      ["first_name", "last_name", "email", "is_active", "is_approved", "can_receive_jobs", "compliance_status", "operator_licence_number"],
      paged.rows,
      paged.total
    );
  }

  if (definition.category === "financial" || ["completed-bookings", "cancelled-bookings", "upcoming-bookings"].includes(query.reportId)) {
    const view =
      query.reportId === "customer-payments"
        ? "admin_booking_payments_list"
        : query.reportId === "refunds"
          ? "admin_refunds_list"
          : query.reportId === "driver-earnings"
            ? "admin_driver_payout_jobs_v1"
            : query.reportId === "driver-payouts" || query.reportId === "outstanding-driver-payouts"
              ? "admin_driver_payout_weekly_v1"
              : query.reportId === "financial-summary"
                ? "admin_org_earnings_summary_v1"
                : "admin_booking_list";
    const loaded = await loadView(staff, view, query, ["reference", "driver_name", "customer_last_name"]);
    let rows = loaded.rows;
    if (query.reportId === "completed-bookings") rows = rows.filter((row) => row.status === "COMPLETED");
    if (query.reportId === "cancelled-bookings") rows = rows.filter((row) => row.status === "CANCELLED");
    if (query.reportId === "outstanding-customer-payments") {
      rows = rows.filter((row) => !row.total_paid_pence || Number(row.total_paid_pence) <= 0);
    }
    if (query.reportId === "revenue" || definition.category === "financial" || query.reportId.includes("booking")) {
      rows = rows.filter((row) =>
        inDateRange(String(row.start_at || row.created_at || row.scheduled_at || ""), period.from, period.to)
      );
    }
    const sample = rows[0] || {};
    const keys = Object.keys(sample).filter((key) => !key.endsWith("_id") && key !== "organization_id").slice(0, 10);
    return finish(keys, keys, rows, loaded.total);
  }

  throw new Error("Report is not available");
}

export function reportRowsAsMatrix(result: ReportResult) {
  return result.rows.map((row) => result.keys.map((key) => row[key] ?? ""));
}
