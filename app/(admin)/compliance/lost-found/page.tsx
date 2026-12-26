"use client";

import { CasesPage } from "@/components/compliance/cases-page";

export default function LostFoundPage() {
  return (
    <CasesPage
      title="Lost & Found"
      subtitle="Starts as Reported, then Searching, Found, collection and close."
      kinds="lost_item,found_item"
      statuses={["Reported", "Searching", "Found", "Awaiting Collection", "Returned", "Unclaimed", "Disposed"]}
    />
  );
}
