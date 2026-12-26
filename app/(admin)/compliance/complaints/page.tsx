"use client";

import { CasesPage } from "@/components/compliance/cases-page";

export default function ComplaintsPage() {
  return (
    <CasesPage
      title="Complaints & Compliments"
      subtitle="Starts as Reported, then investigation, response and close."
      kinds="complaint,compliment"
      statuses={["Reported", "Under Investigation", "Awaiting Response", "Resolved", "Closed"]}
    />
  );
}
