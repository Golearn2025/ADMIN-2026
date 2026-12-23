import { NextResponse } from "next/server";
import { getCurrentOrg } from "@/lib/auth/org";
import { getUserRole, type UserRoleInfo } from "@/lib/auth/roles";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

const DOCUMENT_STAFF_ROLES = ["root", "owner", "admin"] as const;

export type DocumentEntityType = "driver" | "vehicle";

export type DocumentStaffContext = {
  userId: string;
  role: UserRoleInfo;
  currentOrgId: string | null;
  supabase: Awaited<ReturnType<typeof createClient>>;
};

type StaffFailure = { ok: false; response: NextResponse };
type StaffSuccess = { ok: true; staff: DocumentStaffContext };

function unauthorized() {
  return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
}

function forbidden() {
  return NextResponse.json({ error: "Forbidden" }, { status: 403 });
}

function notFound() {
  return NextResponse.json({ error: "Document not found" }, { status: 404 });
}

export async function requireDocumentStaff(): Promise<StaffSuccess | StaffFailure> {
  const role = await getUserRole();
  if (!role.hasAccess) {
    return { ok: false, response: unauthorized() };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { ok: false, response: unauthorized() };
  }

  const currentOrgId = await getCurrentOrg(supabase, user.id);
  if (!role.isSuperAdmin && !currentOrgId) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "No organization context found" },
        { status: 400 }
      ),
    };
  }

  return {
    ok: true,
    staff: {
      userId: user.id,
      role,
      currentOrgId,
      supabase,
    },
  };
}

export async function staffCanAccessOrganization(
  staff: DocumentStaffContext,
  organizationId: string | null | undefined
): Promise<boolean> {
  if (!organizationId) return false;
  if (staff.role.isSuperAdmin) return true;
  if (staff.currentOrgId && staff.currentOrgId !== organizationId) return false;

  const { data: membership } = await staff.supabase
    .from("organization_members")
    .select("role")
    .eq("user_id", staff.userId)
    .eq("organization_id", organizationId)
    .maybeSingle();

  return DOCUMENT_STAFF_ROLES.includes(
    (membership?.role || "") as (typeof DOCUMENT_STAFF_ROLES)[number]
  );
}

export async function resolveDriverOrganizationId(
  driverId: string
): Promise<string | null> {
  const admin = createAdminClient();
  if (!admin) return null;
  const { data } = await admin
    .from("drivers")
    .select("organization_id")
    .eq("id", driverId)
    .maybeSingle();
  return (data?.organization_id as string | null) ?? null;
}

export async function resolveVehicleOrganizationId(
  vehicleId: string
): Promise<string | null> {
  const admin = createAdminClient();
  if (!admin) return null;
  const { data } = await admin
    .from("vehicles")
    .select("organization_id")
    .eq("id", vehicleId)
    .maybeSingle();
  return (data?.organization_id as string | null) ?? null;
}

export async function resolveDocumentOrganizationId(
  documentType: DocumentEntityType,
  documentId: string
): Promise<{ organizationId: string | null; ownerId: string | null }> {
  const admin = createAdminClient();
  if (!admin) return { organizationId: null, ownerId: null };

  if (documentType === "driver") {
    const { data } = await admin
      .from("driver_documents")
      .select("driver_id")
      .eq("id", documentId)
      .maybeSingle();
    const driverId = (data?.driver_id as string | null) ?? null;
    if (!driverId) return { organizationId: null, ownerId: null };
    return {
      organizationId: await resolveDriverOrganizationId(driverId),
      ownerId: driverId,
    };
  }

  const { data } = await admin
    .from("vehicle_documents")
    .select("vehicle_id")
    .eq("id", documentId)
    .maybeSingle();
  const vehicleId = (data?.vehicle_id as string | null) ?? null;
  if (!vehicleId) return { organizationId: null, ownerId: null };
  return {
    organizationId: await resolveVehicleOrganizationId(vehicleId),
    ownerId: vehicleId,
  };
}

export async function requireDocumentAccess(
  documentType: DocumentEntityType,
  documentId: string
): Promise<
  | StaffFailure
  | { ok: true; staff: DocumentStaffContext; organizationId: string; ownerId: string }
> {
  const staffResult = await requireDocumentStaff();
  if (!staffResult.ok) return staffResult;

  const resolved = await resolveDocumentOrganizationId(documentType, documentId);
  if (!resolved.organizationId || !resolved.ownerId) {
    return { ok: false, response: notFound() };
  }

  const allowed = await staffCanAccessOrganization(
    staffResult.staff,
    resolved.organizationId
  );
  if (!allowed) {
    return { ok: false, response: forbidden() };
  }

  return {
    ok: true,
    staff: staffResult.staff,
    organizationId: resolved.organizationId,
    ownerId: resolved.ownerId,
  };
}

export async function requireDriverDocumentScope(
  driverId: string
): Promise<StaffFailure | { ok: true; staff: DocumentStaffContext; organizationId: string }> {
  const staffResult = await requireDocumentStaff();
  if (!staffResult.ok) return staffResult;

  const organizationId = await resolveDriverOrganizationId(driverId);
  if (!organizationId) {
    return {
      ok: false,
      response: NextResponse.json({ error: "Driver not found" }, { status: 404 }),
    };
  }

  const allowed = await staffCanAccessOrganization(staffResult.staff, organizationId);
  if (!allowed) {
    return { ok: false, response: forbidden() };
  }

  return { ok: true, staff: staffResult.staff, organizationId };
}

export async function requireVehicleDocumentScope(
  vehicleId: string
): Promise<StaffFailure | { ok: true; staff: DocumentStaffContext; organizationId: string }> {
  const staffResult = await requireDocumentStaff();
  if (!staffResult.ok) return staffResult;

  const organizationId = await resolveVehicleOrganizationId(vehicleId);
  if (!organizationId) {
    return {
      ok: false,
      response: NextResponse.json({ error: "Vehicle not found" }, { status: 404 }),
    };
  }

  const allowed = await staffCanAccessOrganization(staffResult.staff, organizationId);
  if (!allowed) {
    return { ok: false, response: forbidden() };
  }

  return { ok: true, staff: staffResult.staff, organizationId };
}

export async function requireDocumentsInOrganization(
  staff: DocumentStaffContext,
  documentType: DocumentEntityType,
  documentIds: string[]
): Promise<StaffFailure | { ok: true }> {
  for (const documentId of documentIds) {
    const resolved = await resolveDocumentOrganizationId(documentType, documentId);
    if (!resolved.organizationId) {
      return { ok: false, response: notFound() };
    }
    const allowed = await staffCanAccessOrganization(staff, resolved.organizationId);
    if (!allowed) {
      return { ok: false, response: forbidden() };
    }
  }
  return { ok: true };
}
