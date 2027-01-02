import { NextResponse, type NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { isAcademyHostedRepositoryEnabled, isAcademyLocalEnabled } from "./gate";
import { academyErrorResponse } from "./http";
import { findHostedLearnerIdentity } from "./repository/supabase-commands";
import { AcademyServiceError } from "./services/helpers";
import type { LearnerContext } from "./services/learning";

/** Verifies the existing Supabase sign-in and maps it to a driver or learner. Reads identity only. */
export async function requireAcademyLearner(request: NextRequest): Promise<LearnerContext> {
  if (!isAcademyLocalEnabled()) throw new AcademyServiceError("Not found", 404);
  if (!isAcademyHostedRepositoryEnabled()) throw new AcademyServiceError("Academy is not available yet.", 503);
  const bearer = /^Bearer (\S+)$/i.exec(request.headers.get("authorization") ?? "")?.[1];
  if (!bearer && request.method !== "GET") {
    // Cookie-authenticated writes must come from this site.
    const origin = request.headers.get("origin");
    const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
    let same = false;
    try { same = Boolean(origin && host && new URL(origin).host === host); } catch { same = false; }
    if (!same) throw new AcademyServiceError("Request refused.", 403);
  }
  const client = bearer ? createAdminClient() : await createClient();
  const { data } = (await client?.auth.getUser(bearer)) ?? { data: { user: null } };
  if (!data.user) throw new AcademyServiceError("Sign in to continue.", 401);
  const identity = await findHostedLearnerIdentity(data.user.id);
  if (!identity) throw new AcademyServiceError("This account has no Academy access.", 403);
  return { ...identity, authUserId: data.user.id };
}

export function learnerRoute<P>(handler: (ctx: LearnerContext, params: P, request: NextRequest) => Promise<unknown>) {
  return async (request: NextRequest, context: { params: Promise<P> }) => {
    try {
      const ctx = await requireAcademyLearner(request);
      const result = await handler(ctx, await context.params, request);
      return result instanceof Response ? result : NextResponse.json(result, { headers: { "Cache-Control": "private, no-store" } });
    } catch (error) {
      return academyErrorResponse(error);
    }
  };
}
