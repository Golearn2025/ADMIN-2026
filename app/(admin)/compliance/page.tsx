"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { PageHeader } from "@/components/common";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { QuickActions } from "@/components/compliance/quick-actions";
import { COMPANY_LEGAL_NAME, LICENSED_VEHICLE_CAPACITY, TFL_OPERATOR_LICENCE } from "@/lib/compliance/company";

type Overview = {
  drivers?: number;
  ready_drivers?: number;
  expired_drivers?: number;
  open_complaints?: number;
  open_lost_found?: number;
  open_incidents?: number;
  verification_open?: number;
};

type Capacity = {
  registered_drivers?: number;
  approved_drivers?: number;
  online_drivers?: number;
  eligible_drivers?: number;
  tfl_available_vehicles?: number;
  licensed_capacity?: number;
};

export default function ComplianceOverviewPage() {
  const [overview, setOverview] = useState<Overview | null>(null);
  const [capacity, setCapacity] = useState<Capacity | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void fetch("/api/admin/compliance/overview")
      .then(async (response) => {
        const payload = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(payload.error || "Failed to load overview");
        setOverview(payload.overview || {});
        setCapacity(payload.capacity || {});
      })
      .catch((err) => setError(err instanceof Error ? err.message : "Failed to load overview"));
  }, []);

  const cards = [
    ["Drivers", overview?.drivers],
    ["Ready", overview?.ready_drivers],
    ["Expired", overview?.expired_drivers],
    ["Verification open", overview?.verification_open],
    ["Open complaints", overview?.open_complaints],
    ["Open lost & found", overview?.open_lost_found],
    ["Open incidents", overview?.open_incidents],
    ["TfL available vehicles", capacity?.tfl_available_vehicles],
  ] as const;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Compliance Overview"
        subtitle={`${COMPANY_LEGAL_NAME} · Operator licence ${TFL_OPERATOR_LICENCE} · Licensed capacity ${capacity?.licensed_capacity || LICENSED_VEHICLE_CAPACITY} vehicles`}
      />
      <div className="px-4 sm:px-6 md:px-8 space-y-6">
        {error && (
          <div className="rounded-lg border border-destructive bg-destructive/10 p-4 text-sm text-destructive">{error}</div>
        )}
        <QuickActions />
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {cards.map(([label, value]) => (
            <Card key={label}>
              <CardHeader className="p-4">
                <CardTitle className="text-sm">{label}</CardTitle>
              </CardHeader>
              <CardContent className="p-4 pt-0 text-2xl font-bold">{value ?? "—"}</CardContent>
            </Card>
          ))}
        </div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {[
            ["/compliance/documents", "Document Intelligence"],
            ["/compliance/verification", "Licence Verification"],
            ["/compliance/drivers", "Driver Register"],
            ["/compliance/vehicles", "Vehicle Register"],
            ["/reports", "Reports Centre"],
          ].map(([href, label]) => (
            <Link key={href} href={href} className="rounded-lg border border-border bg-card p-4 text-sm hover:bg-muted">
              {label}
            </Link>
          ))}
        </div>
      </div>
    </div>
  );
}
