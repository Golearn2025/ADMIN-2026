import { getUserRole } from "@/lib/auth/roles";
import { createClient } from "@/lib/supabase/server";

export async function requireAdminAccess() {
  const role = await getUserRole();
  if (!role.hasAccess) return null;

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return null;
  return { user, role };
}
