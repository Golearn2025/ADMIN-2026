import { createClient } from "@/lib/supabase/server";

/**
 * Get current organization for user from database
 * This replaces localStorage-based organization context
 */
export async function getCurrentOrg(supabase: any, userId: string): Promise<string | null> {
  try {
    const { data, error } = await supabase
      .from("user_context")
      .select("current_org_id")
      .eq("auth_user_id", userId)
      .single();

    if (error) {
      console.error("Error getting current org:", error);
      return null;
    }

    return data?.current_org_id || null;
  } catch (error) {
    console.error("Error in getCurrentOrg:", error);
    return null;
  }
}

/**
 * Set current organization for user in database
 * This replaces localStorage-based organization setting
 */
export async function setCurrentOrg(supabase: any, userId: string, orgId: string): Promise<boolean> {
  try {
    const { error } = await supabase
      .from("user_context")
      .upsert({
        auth_user_id: userId,
        current_org_id: orgId,
      });

    if (error) {
      console.error("Error setting current org:", error);
      return false;
    }

    return true;
  } catch (error) {
    console.error("Error in setCurrentOrg:", error);
    return false;
  }
}

/**
 * Auto-detect and set organization for user
 * Used during login to set default organization
 */
async function getDefaultOrganizationId(supabase: any): Promise<string | null> {
  const { data: defaultOrg } = await supabase
    .from("organizations")
    .select("id")
    .eq("is_default", true)
    .eq("is_active", true)
    .maybeSingle();

  if (defaultOrg?.id) return defaultOrg.id;

  const { data: vantageLane } = await supabase
    .from("organizations")
    .select("id")
    .eq("name", "Vantage Lane")
    .eq("is_active", true)
    .maybeSingle();

  return vantageLane?.id ?? null;
}

export async function autoSetOrganization(supabase: any, userId: string): Promise<string | null> {
  try {
    const existingOrgId = await getCurrentOrg(supabase, userId);
    if (existingOrgId) {
      return existingOrgId;
    }

    const { data: memberships, error: membersError } = await supabase
      .from("organization_members")
      .select(`
        organization_id,
        role,
        organizations!inner (
          id,
          name
        )
      `)
      .eq("user_id", userId);

    if (membersError) {
      console.error("Error fetching memberships:", membersError);
      return null;
    }

    const organizations = memberships || [];
    const { data: isSuperAdmin } = await supabase.rpc("get_user_super_admin_status", {
      user_id: userId,
    });

    let selectedOrgId: string | null = null;

    if (organizations.length === 1 && !isSuperAdmin) {
      selectedOrgId = organizations[0].organization_id;
    } else {
      selectedOrgId = await getDefaultOrganizationId(supabase);
      if (!selectedOrgId && organizations.length > 0) {
        selectedOrgId = organizations[0].organization_id;
      }
    }

    if (selectedOrgId) {
      await setCurrentOrg(supabase, userId, selectedOrgId);
    }

    return selectedOrgId;
  } catch (error) {
    console.error("Error in autoSetOrganization:", error);
    return null;
  }
}
