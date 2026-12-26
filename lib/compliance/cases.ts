import type { ComplianceStaff } from "./auth";

export const CASE_PREFIX: Record<string, string> = {
  complaint: "CMP",
  compliment: "CPL",
  lost_item: "LST",
  found_item: "FND",
  incident: "INC",
};

export const CASE_STATUSES: Record<string, string[]> = {
  complaint: ["Reported", "Under Investigation", "Awaiting Response", "Resolved", "Closed"],
  compliment: ["Reported", "Under Investigation", "Awaiting Response", "Resolved", "Closed"],
  lost_item: ["Reported", "Searching", "Found", "Awaiting Collection", "Returned", "Unclaimed", "Disposed"],
  found_item: ["Reported", "Searching", "Found", "Awaiting Collection", "Returned", "Unclaimed", "Disposed"],
  incident: ["Reported", "Under Investigation", "Resolved", "Closed"],
};

export function statusesForKind(kind: string) {
  return CASE_STATUSES[kind] || [];
}

export function normalizeCaseStatus(kind: string, status: string) {
  if (status === "Open") return "Reported";
  return status;
}

export function allowedStatusesForKind(kind: string) {
  const statuses = statusesForKind(kind);
  if (kind === "complaint" || kind === "compliment" || kind === "incident") {
    return [...statuses, "Open"];
  }
  return statuses;
}

export function keepPhoneInput(value: string) {
  return value.replace(/[^\d+\s()./-]/g, "");
}

export async function nextCaseReference(staff: ComplianceStaff, kind: string) {
  const prefix = CASE_PREFIX[kind] || "CSE";
  const { data, error } = await staff.supabase.rpc("next_ops_reference", {
    p_organization_id: staff.organizationId,
    p_prefix: prefix,
  });
  if (error || !data) {
    throw new Error(error?.message || "Could not generate reference");
  }
  return String(data);
}

export async function createCase(
  staff: ComplianceStaff,
  input: Record<string, unknown>
) {
  const kind = String(input.case_kind || "");
  if (!CASE_PREFIX[kind]) throw new Error("Invalid case type");
  const details = String(input.details || "").trim();
  if (!details) throw new Error("Details are required");

  const reference = await nextCaseReference(staff, kind);
  const status = CASE_STATUSES[kind][0];
  const phone = input.complainant_phone ? keepPhoneInput(String(input.complainant_phone)).trim() : "";
  const row = {
    organization_id: staff.organizationId,
    case_kind: kind,
    reference,
    status,
    priority: input.priority || "normal",
    category: input.category || null,
    reported_by_kind: input.reported_by_kind || null,
    against_kind: input.against_kind || null,
    complainant_name: input.complainant_name || null,
    complainant_address: input.complainant_address || null,
    complainant_phone: phone || null,
    details,
    method_to_resolve: input.method_to_resolve || null,
    result: input.result || null,
    company_representative_name: input.company_representative_name || staff.userName,
    contact_channel: input.contact_channel || null,
    booking_id: input.booking_id || null,
    driver_id: input.driver_id || null,
    vehicle_id: input.vehicle_id || null,
    related_booking_at: input.related_booking_at || null,
    occurred_at: input.occurred_at || new Date().toISOString(),
    lost_or_found_place: input.lost_or_found_place || null,
    storage_location: input.storage_location || null,
    handed_in_by: input.handed_in_by || null,
    incident_type: input.incident_type || null,
    severity: input.severity || null,
    immediate_action: input.immediate_action || null,
    assigned_to: input.assigned_to || null,
    assigned_to_name: input.assigned_to_name || null,
    created_by: staff.userId,
    created_by_name: staff.userName,
    updated_by: staff.userId,
  };

  const { data, error } = await staff.supabase.from("ops_cases").insert(row).select("*").single();
  if (error) throw new Error(error.message);

  await staff.supabase.from("ops_case_events").insert({
    organization_id: staff.organizationId,
    case_id: data.id,
    event_type: "created",
    to_status: status,
    note: "Case created",
    actor_id: staff.userId,
    actor_name: staff.userName,
  });

  return data;
}

export async function updateCase(
  staff: ComplianceStaff,
  caseId: string,
  input: Record<string, unknown>
) {
  const { data: current, error: loadError } = await staff.supabase
    .from("ops_cases")
    .select("*")
    .eq("id", caseId)
    .eq("organization_id", staff.organizationId)
    .maybeSingle();
  if (loadError) throw new Error(loadError.message);
  if (!current) throw new Error("Case not found");

  const nextStatus = normalizeCaseStatus(
    current.case_kind,
    input.status ? String(input.status) : String(current.status || "")
  );
  const allowed = allowedStatusesForKind(current.case_kind);
  if (input.status && !allowed.includes(String(input.status))) {
    throw new Error("Invalid status");
  }
  if (!statusesForKind(current.case_kind).includes(nextStatus)) {
    throw new Error("Invalid status");
  }

  const patch: Record<string, unknown> = {
    updated_by: staff.userId,
    updated_at: new Date().toISOString(),
  };
  for (const key of [
    "status",
    "priority",
    "category",
    "details",
    "method_to_resolve",
    "result",
    "assigned_to",
    "assigned_to_name",
    "storage_location",
    "returned_to",
    "returned_on",
    "disposal_method",
    "immediate_action",
    "complainant_name",
    "complainant_phone",
    "complainant_address",
  ]) {
    if (key in input) {
      patch[key] = key === "complainant_phone"
        ? (keepPhoneInput(String(input[key] || "")).trim() || null)
        : (input[key] || null);
    }
  }
  if (input.status || current.status !== nextStatus) patch.status = nextStatus;
  if (nextStatus === "Resolved" || nextStatus === "Returned") {
    patch.resolved_at = new Date().toISOString();
    patch.resolved_by = staff.userId;
  }
  if (nextStatus === "Closed") {
    patch.closed_at = new Date().toISOString();
    patch.closed_by = staff.userId;
  }
  if (current.case_kind === "lost_item" && nextStatus === "Found") {
    patch.case_kind = "found_item";
  }

  const { data, error } = await staff.supabase
    .from("ops_cases")
    .update(patch)
    .eq("id", caseId)
    .eq("organization_id", staff.organizationId)
    .select("*")
    .single();
  if (error) throw new Error(error.message);

  await staff.supabase.from("ops_case_events").insert({
    organization_id: staff.organizationId,
    case_id: caseId,
    event_type: input.note ? "note" : "updated",
    from_status: current.status,
    to_status: nextStatus,
    note: input.note ? String(input.note) : "Case updated",
    actor_id: staff.userId,
    actor_name: staff.userName,
  });

  return data;
}
