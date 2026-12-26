"use client";

import { CasesPage } from "@/components/compliance/cases-page";

export default function IncidentsPage() {
  return (
    <CasesPage
      title="Incidents"
      subtitle="Internal safety, accident, breakdown and conduct records."
      kinds="incident"
      statuses={["Reported", "Under Investigation", "Resolved", "Closed"]}
    />
  );
}
