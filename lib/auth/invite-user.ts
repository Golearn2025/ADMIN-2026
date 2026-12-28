import type { createAdminClient } from "@/lib/supabase/admin";

type AdminClient = NonNullable<ReturnType<typeof createAdminClient>>;

export async function resolveOrInviteAuthUser(
  admin: AdminClient,
  email: string,
  redirectTo: string
): Promise<{ userId: string | null; warning: string | null; error: string | null }> {
  let inviteWarning: string | null = null;

  const { data: invited, error: inviteError } =
    await admin.auth.admin.inviteUserByEmail(email, { redirectTo });

  if (!inviteError && invited?.user?.id) {
    return { userId: invited.user.id, warning: null, error: null };
  }

  const { data: created, error: createError } = await admin.auth.admin.createUser({
    email,
    email_confirm: true,
  });

  if (!createError && created?.user?.id) {
    const { error: linkError } = await admin.auth.admin.generateLink({
      type: "invite",
      email,
      options: { redirectTo },
    });
    return {
      userId: created.user.id,
      warning: linkError?.message ?? null,
      error: null,
    };
  }

  const { data: linkData, error: linkError } = await admin.auth.admin.generateLink({
    type: "magiclink",
    email,
    options: { redirectTo },
  });

  if (linkError || !linkData?.user?.id) {
    return {
      userId: null,
      warning: null,
      error:
        inviteError?.message ||
        createError?.message ||
        linkError?.message ||
        "Failed to invite user",
    };
  }

  inviteWarning =
    inviteError?.message ||
    createError?.message ||
    "User already existed; membership updated";

  return { userId: linkData.user.id, warning: inviteWarning, error: null };
}
