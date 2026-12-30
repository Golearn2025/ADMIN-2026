import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { loadFleetDriverStatuses, summarizeFleet } from "../lib/compliance/fleet-driver-status";

function loadEnv() {
  const text = readFileSync(resolve(process.cwd(), ".env.local"), "utf8");
  for (const line of text.split("\n")) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#") || !trimmed.includes("=")) continue;
    const index = trimmed.indexOf("=");
    const key = trimmed.slice(0, index);
    const value = trimmed.slice(index + 1).trim().replace(/^['"]|['"]$/g, "");
    if (!process.env[key]) process.env[key] = value;
  }
}

async function main() {
  loadEnv();
  const drivers = await loadFleetDriverStatuses();
  const summary = summarizeFleet(drivers);
  const restrictionCounts: Record<string, number> = {};
  for (const row of drivers.filter((item) => item.restrictedIfEnforced)) {
    for (const reason of row.restrictionReasons) restrictionCounts[reason] = (restrictionCounts[reason] || 0) + 1;
  }
  console.log(
    JSON.stringify(
      {
        today: "30/12/2026",
        summary,
        restrictionCounts: Object.entries(restrictionCounts).sort((a, b) => b[1] - a[1]).slice(0, 20),
        queue: drivers.slice(0, 25).map((row) => ({
          driverCode: row.driverCode,
          nextAction: row.nextAction,
          activationDistance: row.activationDistance,
          currentlyCompliant: row.currentlyCompliant,
          activationReady: row.activationReady,
          liveCanReceiveJobs: row.liveCanReceiveJobs,
        })),
        drivers: drivers.map((row) => ({
          driverCode: row.driverCode,
          accountApproved: row.accountApproved,
          documentsApproved: row.documentsApproved,
          mandatoryPresent: row.mandatoryPresent,
          currentlyCompliant: row.currentlyCompliant,
          identityReviewed: row.identityReviewed,
          officiallyVerified: row.officiallyVerified,
          activationReady: row.activationReady,
          liveCanReceiveJobs: row.liveCanReceiveJobs,
          liveAppVehicleEligible: row.liveAppVehicleEligible,
          liveDriverEligibility: row.liveDriverEligibility,
          canReceiveJobsIfEnforced: row.canReceiveJobsIfEnforced,
          photosOnly: row.photosOnly,
          needsPhotoUpload: row.needsPhotoUpload,
          needsOfficialVerification: row.needsOfficialVerification,
          needsAdminIntervention: row.needsAdminIntervention,
          needsDriverUpload: row.needsDriverUpload,
          autoApprovableEligibleDocs: row.autoApprovableEligibleDocs,
          nextAction: row.nextAction,
          restrictionReasons: row.restrictionReasons,
        })),
      },
      null,
      2
    )
  );
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
