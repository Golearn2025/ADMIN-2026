import { createAdminClient } from "@/lib/supabase/admin";
import { scanOrgDocumentsOcr } from "../service";

export type OrgScanJobStatus = {
  running: boolean;
  startedAt: string | null;
  finishedAt: string | null;
  driversTotal: number;
  driversDone: number;
  scanned: number;
  failed: number;
  error: string | null;
};

const EMPTY_STATUS: OrgScanJobStatus = {
  running: false,
  startedAt: null,
  finishedAt: null,
  driversTotal: 0,
  driversDone: 0,
  scanned: 0,
  failed: 0,
  error: null,
};

type ScanGlobal = typeof globalThis & {
  __vlOrgOcrScan?: OrgScanJobStatus;
};

function store() {
  const globalState = globalThis as ScanGlobal;
  if (!globalState.__vlOrgOcrScan) {
    globalState.__vlOrgOcrScan = { ...EMPTY_STATUS };
  }
  return globalState.__vlOrgOcrScan;
}

export function getOrgScanJobStatus(): OrgScanJobStatus {
  return { ...store() };
}

export function startOrgScanJob(input: {
  organizationId: string;
  actorId: string;
}): OrgScanJobStatus {
  const status = store();
  if (status.running) return { ...status };

  const admin = createAdminClient();
  if (!admin) {
    status.error = "OCR scan could not start";
    return { ...status };
  }

  status.running = true;
  status.startedAt = new Date().toISOString();
  status.finishedAt = null;
  status.driversTotal = 0;
  status.driversDone = 0;
  status.scanned = 0;
  status.failed = 0;
  status.error = null;

  void scanOrgDocumentsOcr(admin, {
    organizationId: input.organizationId,
    actorId: input.actorId,
    onProgress: (progress) => {
      status.driversTotal = progress.driversTotal;
      status.driversDone = progress.driversDone;
      status.scanned = progress.scanned;
      status.failed = progress.failed;
    },
  })
    .then((summary) => {
      status.scanned = summary.scanned;
      status.failed = summary.failed;
      status.driversDone = summary.drivers;
      status.driversTotal = summary.drivers;
      status.running = false;
      status.finishedAt = new Date().toISOString();
    })
    .catch((error) => {
      status.running = false;
      status.finishedAt = new Date().toISOString();
      status.error = error instanceof Error ? error.message : "OCR scan failed";
    });

  return { ...status };
}
