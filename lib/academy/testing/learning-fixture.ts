import { FOUNDATION_PACKAGE_ID } from "../content/foundation";
import { photoStatus } from "../programme/photos";
import { changeLifecycle, confirmImport, getWorkspace, previewImport } from "../services/programme";
import { foundationFixture } from "./foundation-fixture";

/** Foundation imported into an in-memory store. Approvals here exist only in tests. */
export async function learningFixture() {
  const f = foundationFixture();
  const src = { packageId: FOUNDATION_PACKAGE_ID };
  const plan = (await previewImport(f.ctx, f.courseId, src)).plan!;
  const add = plan.modules.flatMap((m) => m.lessons).filter((l) => l.status === "new").map((l) => l.contentId);
  await confirmImport(f.ctx, f.courseId, { ...src, token: plan.token, add, confirmed: true });
  const s = f.repo.read();
  s.drivers = [...s.drivers!, { ...s.drivers![0], id: "driver-cara-moss", displayName: "Cara Moss" }, { ...s.drivers![0], id: "driver-old", displayName: "Old Driver", status: "inactive" }];
  f.repo.write(s);
  const approve = () => {
    const next = f.repo.read();
    for (const l of next.lessons) {
      if (["temporary", "missing"].includes(photoStatus(l))) l.mediaId = f.mediaId;
      for (const r of l.content.meta?.review ?? []) r.status = "confirmed";
      for (const q of l.content.assessment?.questions ?? []) q.status = "approved";
      if (l.content.certificate) l.content.certificate.approved = true;
    }
    f.repo.write(next);
  };
  const workspace = (version?: string) => getWorkspace(f.ctx, f.courseId, "course", version);
  const act = async (action: string, extra: object = {}) => {
    const lc = (await workspace()).lifecycle!;
    return changeLifecycle(f.ctx, f.courseId, { action, confirmed: true, versionId: lc.versionId, token: lc.token, ...extra });
  };
  return { ...f, approve, workspace, act };
}
