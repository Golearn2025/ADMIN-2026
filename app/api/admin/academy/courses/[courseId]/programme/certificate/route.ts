import { programmeRoute, readBody } from "@/lib/academy/programme/route";
import { buildCertificatePdf } from "@/lib/academy/programme/certificate-pdf";
import { SAMPLE_NAME, sampleCertificate } from "@/lib/academy/programme/certificates";
import { parseCertificate } from "@/lib/academy/programme/validate";
import { certificateLesson } from "@/lib/academy/programme/workspace";
import { AcademyServiceError } from "@/lib/academy/services/helpers";
import { getWorkspace } from "@/lib/academy/services/programme";
import type { FieldError } from "@/lib/academy/validation/shared";

/** Sample certificates only. Nothing is issued or stored. */
export const POST = programmeRoute(async (ctx, id, req) => {
  const body = await readBody(req);
  const workspace = await getWorkspace(ctx, id, typeof body.source === "string" ? body.source : null, typeof body.versionId === "string" ? body.versionId : null);
  const errors: FieldError[] = [];
  const settings = parseCertificate(body.certificate ?? certificateLesson(workspace)?.content.certificate, errors);
  if (errors.length) throw new AcademyServiceError(errors[0].message, 400, errors);
  const name = (typeof body.learnerName === "string" && body.learnerName.trim().slice(0, 80)) || SAMPLE_NAME;
  const pdf = await buildCertificatePdf(sampleCertificate(settings, new Date().toISOString(), name));
  return new Response(new Uint8Array(pdf), { headers: { "Content-Type": "application/pdf", "Content-Disposition": 'attachment; filename="vantage-lane-sample-certificate.pdf"', "Cache-Control": "no-store" } });
});
