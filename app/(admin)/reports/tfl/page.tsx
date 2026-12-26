"use client";
import { ReportRunner } from "@/components/compliance/report-runner";
export default function TflReportsPage() {
  return <ReportRunner title="TfL & Compliance Reports" subtitle="Official registers and weekly upload drafts. Missing rows stay listed." category="tfl" initialReportId="tfl-weekly-drivers" />;
}
