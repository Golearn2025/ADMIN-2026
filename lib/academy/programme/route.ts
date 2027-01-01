import { NextRequest, NextResponse } from "next/server";
import type { AcademyAccessContext } from "../facade";
import { academyAccessContext, academyErrorResponse, requireAcademyAdmin } from "../http";
import { AcademyServiceError } from "../services/helpers";

const MAX_BYTES = 5_000_000;

/** Every programme endpoint requires an authenticated Academy administrator. */
export function programmeRoute(handler: (ctx: AcademyAccessContext, courseId: string, request: NextRequest) => Promise<unknown>) {
  return async (request: NextRequest, context: { params: Promise<{ courseId: string }> }) => {
    const gate = await requireAcademyAdmin();
    if ("error" in gate && gate.error) return gate.error;
    try {
      const { courseId } = await context.params;
      const result = await handler(academyAccessContext(gate), courseId, request);
      return result instanceof Response ? result : NextResponse.json(result, { headers: { "Cache-Control": "no-store" } });
    } catch (error) {
      return academyErrorResponse(error);
    }
  };
}

export async function readBody(request: NextRequest): Promise<Record<string, unknown>> {
  const text = await request.text();
  if (text.length > MAX_BYTES) throw new AcademyServiceError("The file is too large. The limit is 5 MB.", 413);
  try {
    const body = JSON.parse(text);
    if (body && typeof body === "object" && !Array.isArray(body)) return body;
  } catch {
    /* reported below */
  }
  throw new AcademyServiceError("The request is not valid JSON.", 400);
}
