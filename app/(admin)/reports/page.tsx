"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { PageHeader } from "@/components/common";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { ReportDefinition } from "@/lib/compliance/reports/catalog";

const CATEGORIES = [
  { id: "tfl", title: "TfL & Compliance Reports", href: "/reports/tfl" },
  { id: "financial", title: "Financial Reports", href: "/reports/financial" },
  { id: "drivers", title: "Driver Reports", href: "/reports/drivers" },
  { id: "vehicles", title: "Vehicle Reports", href: "/reports/vehicles" },
  { id: "operational", title: "Operational Reports", href: "/reports/operational" },
] as const;

export default function ReportsCentrePage() {
  const [reports, setReports] = useState<ReportDefinition[]>([]);

  useEffect(() => {
    void fetch("/api/admin/reports/catalog")
      .then((response) => response.json())
      .then((payload) => setReports(payload.reports || []));
  }, []);

  const counts = useMemo(() => {
    const map: Record<string, number> = {};
    for (const report of reports) map[report.category] = (map[report.category] || 0) + 1;
    return map;
  }, [reports]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Reports Centre"
        subtitle="Shared filters, Europe/London periods, and CSV / Excel / PDF export. Historical official versions stay in Report History."
      />
      <div className="px-4 sm:px-6 md:px-8 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {CATEGORIES.map((category) => (
          <Link key={category.id} href={category.href}>
            <Card>
              <CardHeader>
                <CardTitle>{category.title}</CardTitle>
              </CardHeader>
              <CardContent className="text-sm text-muted-foreground">
                {counts[category.id] || 0} reports
              </CardContent>
            </Card>
          </Link>
        ))}
        <Link href="/reports/history">
          <Card>
            <CardHeader>
              <CardTitle>Report History</CardTitle>
            </CardHeader>
            <CardContent className="text-sm text-muted-foreground">Saved drafts, approvals and submissions</CardContent>
          </Card>
        </Link>
        <Link href="/reports/inspection-pack">
          <Card>
            <CardHeader>
              <CardTitle>Inspection Pack</CardTitle>
            </CardHeader>
            <CardContent className="text-sm text-muted-foreground">Combined registers for a TfL inspection</CardContent>
          </Card>
        </Link>
        <Link href="/reports/extraction">
          <Card>
            <CardHeader>
              <CardTitle>Document extraction</CardTitle>
            </CardHeader>
            <CardContent className="text-sm text-muted-foreground">Existing OCR review list</CardContent>
          </Card>
        </Link>
      </div>
    </div>
  );
}
