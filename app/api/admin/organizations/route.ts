import { NextRequest, NextResponse } from "next/server";
import { getUserRole } from "@/lib/auth/roles";
import { resolveOrInviteAuthUser } from "@/lib/auth/invite-user";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";

type OrgMember = { user_id: string; role: string; auth_users: { email: string } };

/** auth.users is not exposed to PostgREST, so emails come from the Auth admin API. */
async function getMembersByOrg(
  supabase: Awaited<ReturnType<typeof createClient>>,
  orgIds: string[]
): Promise<Map<string, OrgMember[]>> {
  const byOrg = new Map<string, OrgMember[]>();
  if (!orgIds.length) return byOrg;

  const admin = createAdminClient();
  const { data: rows, error } = await (admin ?? supabase)
    .from("organization_members")
    .select("organization_id, user_id, role")
    .in("organization_id", orgIds);

  if (error) {
    console.error("Error fetching organization members:", error);
    return byOrg;
  }

  const emailById = new Map<string, string>();
  if (admin) {
    const userIds = Array.from(new Set((rows || []).map((r) => r.user_id)));
    const { data: listed } = await admin.auth.admin.listUsers({ perPage: 1000 });
    for (const user of listed?.users || []) {
      if (user.email && userIds.includes(user.id)) emailById.set(user.id, user.email);
    }
    const missingIds = userIds.filter((id) => !emailById.has(id));
    await Promise.all(
      missingIds.map(async (id) => {
        const { data } = await admin.auth.admin.getUserById(id);
        if (data?.user?.email) emailById.set(id, data.user.email);
      })
    );
  }

  for (const row of rows || []) {
    const list = byOrg.get(row.organization_id) ?? [];
    list.push({
      user_id: row.user_id,
      role: row.role,
      auth_users: { email: emailById.get(row.user_id) ?? "" },
    });
    byOrg.set(row.organization_id, list);
  }
  return byOrg;
}

type OrgPeopleCounts = {
  member_count: number;
  admin_count: number;
  client_count: number;
  driver_count: number;
};

const ADMIN_ROLES = new Set(["root", "owner", "admin"]);

function emptyPeopleCounts(): OrgPeopleCounts {
  return { member_count: 0, admin_count: 0, client_count: 0, driver_count: 0 };
}

/** Staff, admins, clients and drivers — used by the list and the topbar switcher. */
async function getPeopleCountsByOrg(
  supabase: Awaited<ReturnType<typeof createClient>>,
  orgIds: string[]
): Promise<Map<string, OrgPeopleCounts>> {
  const counts = new Map<string, OrgPeopleCounts>();
  if (!orgIds.length) return counts;
  for (const id of orgIds) counts.set(id, emptyPeopleCounts());

  const admin = createAdminClient();
  const db = admin ?? supabase;

  const [membersResult, customersResult, driversResult] = await Promise.all([
    db.from("organization_members").select("organization_id, role").in("organization_id", orgIds),
    db.from("customers").select("organization_id").in("organization_id", orgIds).is("deleted_at", null),
    db.from("drivers").select("organization_id").in("organization_id", orgIds).is("deleted_at", null),
  ]);

  if (membersResult.error) {
    console.error("Error fetching organization member counts:", membersResult.error);
  } else {
    for (const row of membersResult.data || []) {
      const current = counts.get(row.organization_id) ?? emptyPeopleCounts();
      current.member_count += 1;
      if (ADMIN_ROLES.has(row.role)) current.admin_count += 1;
      counts.set(row.organization_id, current);
    }
  }

  if (customersResult.error) {
    console.error("Error fetching organization client counts:", customersResult.error);
  } else {
    for (const row of customersResult.data || []) {
      const current = counts.get(row.organization_id) ?? emptyPeopleCounts();
      current.client_count += 1;
      counts.set(row.organization_id, current);
    }
  }

  if (driversResult.error) {
    console.error("Error fetching organization driver counts:", driversResult.error);
  } else {
    for (const row of driversResult.data || []) {
      if (!row.organization_id) continue;
      const current = counts.get(row.organization_id) ?? emptyPeopleCounts();
      current.driver_count += 1;
      counts.set(row.organization_id, current);
    }
  }

  return counts;
}

function withPeopleCounts<T extends { id: string }>(
  org: T,
  counts: Map<string, OrgPeopleCounts>
) {
  const people = counts.get(org.id) ?? emptyPeopleCounts();
  return {
    ...org,
    member_count: people.member_count,
    admin_count: people.admin_count,
    client_count: people.client_count,
    driver_count: people.driver_count,
  };
}

export async function GET(request: NextRequest) {
  try {
    const { orgId, hasAccess, isSuperAdmin } = await getUserRole();
    const light = request.nextUrl.searchParams.get("light") === "1";

    if (!hasAccess) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const supabase = await createClient();

    const LIGHT_ORG_COLS =
      "id, name, org_type, is_active, is_default, created_at" as const;

    if (isSuperAdmin) {
      const orgQuery = light
        ? supabase
            .from("organizations")
            .select(LIGHT_ORG_COLS)
            .eq("is_active", true)
            .order("created_at", { ascending: false })
        : supabase
            .from("organizations")
            .select("*")
            .eq("is_active", true)
            .order("created_at", { ascending: false });

      const { data: organizations, error } = await orgQuery;

      if (error) {
        console.error("Error fetching organizations:", error);
        return NextResponse.json({ error: "Failed to fetch organizations" }, { status: 500 });
      }

      const orgs = organizations || [];

      const peopleCounts = await getPeopleCountsByOrg(
        supabase,
        orgs.map((org) => org.id)
      );

      if (light) {
        return NextResponse.json({
          organizations: orgs.map((org) => ({
            ...withPeopleCounts(org, peopleCounts),
            members: [],
            organization_members: [],
          })),
          isSuperAdmin: true,
          light: true,
        });
      }

      const membersByOrg = await getMembersByOrg(
        supabase,
        orgs.map((org) => org.id)
      );

      const orgsWithMembers = orgs.map((org) => {
        const members = membersByOrg.get(org.id) ?? [];
        return {
          ...withPeopleCounts(org, peopleCounts),
          members,
          organization_members: members,
        };
      });

      return NextResponse.json({
        organizations: orgsWithMembers,
        isSuperAdmin: true,
      });
    }

    // Regular users see only their organization
    if (!orgId) {
      return NextResponse.json({ error: "No organization context" }, { status: 400 });
    }

    const singleQuery = light
      ? supabase
          .from("organizations")
          .select(LIGHT_ORG_COLS)
          .eq("id", orgId)
          .single()
      : supabase.from("organizations").select("*").eq("id", orgId).single();

    const { data: organization, error } = await singleQuery;

    if (error) {
      console.error("Error fetching organization:", error);
      return NextResponse.json({ error: "Failed to fetch organization" }, { status: 500 });
    }

    const peopleCounts = await getPeopleCountsByOrg(supabase, [organization.id]);

    if (light) {
      return NextResponse.json({
        organizations: [
          {
            ...withPeopleCounts(organization, peopleCounts),
            members: [],
            organization_members: [],
          },
        ],
        isSuperAdmin: false,
        light: true,
      });
    }

    const members =
      (await getMembersByOrg(supabase, [organization.id])).get(organization.id) ??
      [];

    return NextResponse.json({
      organizations: [
        {
          ...withPeopleCounts(organization, peopleCounts),
          members,
          organization_members: members,
        },
      ],
      isSuperAdmin: false,
    });
  } catch (error) {
    console.error("Error in organizations GET:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const { hasAccess, isSuperAdmin } = await getUserRole();

    if (!hasAccess) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    if (!isSuperAdmin) {
      return NextResponse.json({ error: "Only super admins can create organizations" }, { status: 403 });
    }

    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    const admin = createAdminClient();
    if (!admin) {
      return NextResponse.json(
        { error: "Server misconfiguration: admin client unavailable" },
        { status: 500 }
      );
    }

    const body = await request.json();
    const name = typeof body.name === "string" ? body.name.trim() : "";
    const org_type = typeof body.org_type === "string" ? body.org_type.trim() : "";
    const admin_email =
      typeof body.admin_email === "string" ? body.admin_email.trim().toLowerCase() : "";
    const timezone = typeof body.timezone === "string" && body.timezone ? body.timezone : "Europe/London";
    const currency = typeof body.currency === "string" && body.currency ? body.currency : "GBP";

    if (!name || !org_type) {
      return NextResponse.json({ error: "Name and type are required" }, { status: 400 });
    }

    if (admin_email && !admin_email.includes("@")) {
      return NextResponse.json({ error: "A valid admin email is required" }, { status: 400 });
    }

    const { data: organization, error: orgError } = await admin
      .from("organizations")
      .insert({
        name,
        org_type,
        is_active: true,
        is_default: false,
        created_by: user?.id,
      })
      .select()
      .single();

    if (orgError || !organization) {
      console.error("Error creating organization:", orgError);
      return NextResponse.json({ error: "Failed to create organization" }, { status: 500 });
    }

    const { error: settingsError } = await admin
      .from("organization_settings")
      .insert({
        organization_id: organization.id,
        timezone,
        currency,
        platform_commission_pct: 0.10,
        operator_commission_pct: 0.09,
        pricing_source: "render",
        vat_rate: 0.20,
        booking_lead_time_hours: 2,
        max_advance_booking_days: 365,
      });

    if (settingsError) {
      console.error("Error creating organization settings:", settingsError);
    }

    let inviteWarning: string | null = null;
    let invitedAdmin = false;

    if (admin_email) {
      const resolved = await resolveOrInviteAuthUser(
        admin,
        admin_email,
        `${request.nextUrl.origin}/login`
      );

      if (!resolved.userId) {
        inviteWarning = resolved.error || "Organization created, but the admin invite failed";
      } else {
        const { data: existingMember } = await admin
          .from("organization_members")
          .select("id")
          .eq("organization_id", organization.id)
          .eq("user_id", resolved.userId)
          .maybeSingle();

        if (!existingMember?.id) {
          const { error: memberError } = await admin.from("organization_members").insert({
            organization_id: organization.id,
            user_id: resolved.userId,
            role: "admin",
          });

          if (memberError) {
            inviteWarning = memberError.message;
          } else {
            invitedAdmin = true;
            inviteWarning = resolved.warning;
          }
        } else {
          invitedAdmin = true;
          inviteWarning = resolved.warning;
        }
      }
    }

    return NextResponse.json({
      organization,
      invitedAdmin,
      message: invitedAdmin
        ? "Organization created and admin invited"
        : "Organization created successfully",
      ...(inviteWarning ? { warning: inviteWarning } : {}),
    });
  } catch (error) {
    console.error("Error in organizations POST:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
