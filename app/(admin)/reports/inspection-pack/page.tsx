"use client";

import { ReportRunner } from "@/components/compliance/report-runner";

export default function InspectionPackPage() {
  return (
    <ReportRunner
      title="Inspection Pack"
      subtitle="Open each required register, then export PDF or Excel. Combined ZIP evidence stays a later step."
      category="tfl"
      initialReportId="driver-register"
    />
  );
}
