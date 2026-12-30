"use client";

import type { ComponentType } from "react";
import { Badge } from "@/components/ui/badge";
import {
  Shield,
  CheckCircle,
  XCircle,
  AlertTriangle,
  FileText,
  Car,
  User,
  Clock,
} from "lucide-react";
import type { Driver, DriverDocument, VehicleDocument } from "@/lib/features/drivers/drivers.types";
import {
  buildDriverComplianceRows,
  buildVehicleComplianceRows,
  getDriverComplianceBreakdown,
} from "@/lib/features/drivers/compliance.utils";
import { ComplianceDocumentList } from "../ComplianceDocumentList";
import { DriverComplianceWorkspace } from "@/components/document-intelligence/DriverComplianceWorkspace";
import { DriverFleetStatusPanel } from "@/components/drivers/DriverFleetStatusPanel";

interface DriverComplianceTabProps {
  driver: Driver;
  driverDocuments: DriverDocument[];
  vehicleDocuments: VehicleDocument[];
  vehicles?: { id?: string; vehicle_id?: string; license_plate?: string; plate?: string }[];
}

function StatCell({
  label,
  value,
  tone,
}: {
  label: string;
  value: number | string;
  tone?: "default" | "green" | "red" | "orange";
}) {
  const valueClass =
    tone === "green"
      ? "text-green-600"
      : tone === "red"
        ? "text-red-600"
        : tone === "orange"
          ? "text-orange-600"
          : "text-foreground";

  return (
    <div className="flex flex-col items-center justify-center rounded-lg border border-border bg-muted/30 p-3 text-center min-w-0">
      <dt className="text-xs text-muted-foreground leading-tight">{label}</dt>
      <dd className={`text-xl font-bold mt-1 ${valueClass}`}>{value}</dd>
    </div>
  );
}

function SummaryCard({
  icon: Icon,
  title,
  children,
}: {
  icon: ComponentType<{ className?: string }>;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <div className="rounded-lg border border-border bg-card p-4 md:p-6 flex flex-col items-center text-center sm:items-start sm:text-left">
      <div className="flex items-center justify-center gap-2 mb-3 w-full sm:justify-start">
        <Icon className="h-5 w-5 shrink-0 text-primary" />
        <h3 className="font-semibold text-sm md:text-base leading-snug">{title}</h3>
      </div>
      <div className="w-full flex flex-col items-center sm:items-start">{children}</div>
    </div>
  );
}

export function DriverComplianceTab({
  driver,
  driverDocuments,
  vehicleDocuments,
  vehicles = [],
}: DriverComplianceTabProps) {
  const breakdown = getDriverComplianceBreakdown(driver);
  const driverRows = buildDriverComplianceRows(driverDocuments);
  const vehicleRows = buildVehicleComplianceRows(vehicleDocuments, vehicles);
  const paperRows = vehicleRows.rows.filter((r) => r.kind !== "photo");
  const photoRows = vehicleRows.rows.filter((r) => r.kind === "photo");

  const driverUploaded = driverRows.approved + driverRows.pending;
  const vehicleUploaded = vehicleRows.approved + vehicleRows.pending;
  const driverProgress =
    driverRows.rows.filter((r) => !r.optional).length > 0
      ? (driverUploaded / driverRows.rows.filter((r) => !r.optional).length) * 100
      : 0;
  const vehicleRequiredCount = vehicleRows.rows.filter((r) => !r.optional).length;
  const photoRequiredCount = photoRows.length;
  const photosApproved = photoRows.filter((row) => row.status === "approved").length;
  const photosUploaded = photoRows.filter((row) => row.status !== "missing").length;
  const vehicleProgress =
    vehicleRequiredCount > 0 ? (vehicleUploaded / vehicleRequiredCount) * 100 : 0;

  const requirements = [
    { label: "Driver active", met: driver.is_active, icon: User },
    { label: "Driver approved", met: driver.is_approved, icon: Shield },
    {
      label: "Has vehicle",
      met: driver.total_vehicles > 0,
      icon: Car,
      detail:
        driver.total_vehicles > 0
          ? `${driver.total_vehicles} vehicle${driver.total_vehicles > 1 ? "s" : ""}`
          : undefined,
    },
    {
      label: "Driver documents complete",
      met: driverRows.missing === 0 && driverRows.expired === 0 && driverRows.rejected === 0 && driverRows.pending === 0,
      icon: FileText,
      detail: `${driverRows.approved}/${driverRows.rows.filter((row) => !row.optional).length} approved · ${driverRows.pending} in review · ${driverRows.missing} missing`,
    },
    {
      label: "Vehicle documents & photos complete",
      met:
        driver.total_vehicles > 0 &&
        vehicleRows.missing === 0 &&
        vehicleRows.expired === 0 &&
        vehicleRows.rejected === 0 &&
        vehicleRows.pending === 0,
      icon: Car,
      detail:
        driver.total_vehicles > 0
          ? `${vehicleRows.approved}/${vehicleRequiredCount} approved · ${photosApproved}/${photoRequiredCount} photos approved`
          : "No vehicle",
    },
    {
      label: "No expired documents",
      met: driverRows.expired + vehicleRows.expired === 0,
      icon: Clock,
      detail:
        driverRows.expired + vehicleRows.expired > 0
          ? `${driverRows.expired + vehicleRows.expired} expired`
          : undefined,
    },
  ];

  const issues: string[] = [];
  if (!driver.is_active) issues.push("Driver account is not active");
  if (!driver.is_approved) issues.push("Driver is not approved");
  if (driver.total_vehicles === 0) issues.push("No vehicle registered");
  if (driverRows.missing > 0)
    issues.push(`${driverRows.missing} driver document(s) missing`);
  if (driverRows.pending > 0)
    issues.push(`${driverRows.pending} driver document(s) waiting for review`);
  if (vehicleRows.missing > 0)
    issues.push(`${vehicleRows.missing} vehicle document/photo(s) missing`);
  if (vehicleRows.pending > 0)
    issues.push(`${vehicleRows.pending} vehicle document/photo(s) waiting for review`);
  if (driverRows.expired + vehicleRows.expired > 0)
    issues.push(
      `${driverRows.expired + vehicleRows.expired} document(s) expired`
    );

  const statusBadge = (status: string) => {
    switch (status) {
      case "ok":
        return <Badge variant="success">Compliant</Badge>;
      case "expired":
        return <Badge variant="warning">Expired documents</Badge>;
      case "missing":
        return <Badge variant="destructive">Missing documents</Badge>;
      case "no_vehicle":
        return <Badge variant="warning">No vehicle</Badge>;
      default:
        return <Badge variant="secondary">{status}</Badge>;
    }
  };

  return (
    <div className="space-y-6">
      <DriverComplianceWorkspace driverId={driver.id} />
      <DriverFleetStatusPanel driverId={driver.id} />

      <div className="grid gap-3 grid-cols-1 sm:grid-cols-3">
        <SummaryCard icon={Shield} title="Compliance status">
          <Badge variant={driver.fleet_compliance_status === "Compliant" ? "success" : driver.fleet_compliance_status === "Needs Review" ? "warning" : "destructive"}>
            {driver.fleet_compliance_status || driver.compliance_status}
          </Badge>
        </SummaryCard>
        <SummaryCard icon={CheckCircle} title="Job eligibility">
          <Badge variant={driver.fleet_job_eligibility === "Ready" ? "success" : driver.fleet_job_eligibility === "Restricted" ? "warning" : "destructive"}>
            {driver.fleet_job_eligibility || driver.eligibility_label || "Not Eligible"}
          </Badge>
        </SummaryCard>
        <SummaryCard icon={User} title="Account status">
          <Badge variant={driver.fleet_account_status === "Approved / Active" ? "success" : "secondary"}>
            {driver.fleet_account_status || (driver.is_active ? "Active" : "Inactive")}
          </Badge>
        </SummaryCard>
      </div>

      {/* Driver documents */}
      <section className="rounded-lg border border-border bg-card p-4 md:p-6 space-y-4">
        <div className="flex flex-col items-center gap-2 text-center sm:flex-row sm:items-center sm:text-left sm:gap-3">
          <FileText className="h-6 w-6 text-primary shrink-0" />
          <div>
            <h3 className="text-lg font-semibold">Driver documents</h3>
            <p className="text-sm text-muted-foreground">
              Required per driver (identity, licence, PCO, etc.)
            </p>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
          <StatCell label="Required" value={driverRows.rows.filter((row) => !row.optional).length} />
          <StatCell label="Approved" value={driverRows.approved} tone="green" />
          <StatCell label="In review" value={driverRows.pending} tone="orange" />
          <StatCell label="Missing" value={driverRows.missing} tone="red" />
          <StatCell label="Expired" value={driverRows.expired} tone="red" />
        </div>

        <div>
          <div className="flex justify-between text-sm mb-1">
            <span>Driver documents progress</span>
            <span>{Math.round(driverProgress)}%</span>
          </div>
          <div className="h-2 rounded-full bg-muted overflow-hidden">
            <div
              className="h-full bg-primary transition-all"
              style={{ width: `${Math.min(100, driverProgress)}%` }}
            />
          </div>
        </div>

        <ComplianceDocumentList
          rows={driverRows.rows}
          emptyMessage="No driver documents uploaded"
        />
      </section>

      {/* Vehicle documents */}
      <section className="rounded-lg border border-border bg-card p-4 md:p-6 space-y-4">
        <div className="flex flex-col items-center gap-2 text-center sm:flex-row sm:items-center sm:text-left sm:gap-3">
          <Car className="h-6 w-6 text-primary shrink-0" />
          <div>
            <h3 className="text-lg font-semibold">Vehicle documents &amp; photos</h3>
            <p className="text-sm text-muted-foreground">
              {breakdown.vehicle.papersPerVehicle} papers + {breakdown.vehicle.photosPerVehicle} photos
              {" × "}
              {breakdown.vehicle.vehicles} vehicle(s) = {vehicleRequiredCount} required.
              Hire Agreement is optional.
            </p>
          </div>
        </div>

        {driver.total_vehicles === 0 ? (
          <p className="text-center text-sm text-muted-foreground py-4">
            No vehicle — car documents and photos do not apply yet.
          </p>
        ) : (
          <>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
              <StatCell label="Required" value={vehicleRequiredCount} />
              <StatCell label="Approved" value={vehicleRows.approved} tone="green" />
              <StatCell label="In review" value={vehicleRows.pending} tone="orange" />
              <StatCell label="Missing" value={vehicleRows.missing} tone="red" />
              <StatCell label="Expired" value={vehicleRows.expired} tone="red" />
            </div>

            <div>
              <div className="flex justify-between text-sm mb-1">
                <span>Vehicle progress (papers + photos)</span>
                <span>{Math.round(vehicleProgress)}%</span>
              </div>
              <div className="h-2 rounded-full bg-muted overflow-hidden">
                <div
                  className="h-full bg-primary transition-all"
                  style={{ width: `${Math.min(100, vehicleProgress)}%` }}
                />
              </div>
            </div>

            <div className="space-y-3">
              <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Car documents
              </p>
              <ComplianceDocumentList
                rows={paperRows}
                emptyMessage="No vehicle papers uploaded"
              />
              <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground pt-2">
                Car photos
              </p>
              <ComplianceDocumentList
                rows={photoRows}
                emptyMessage="No vehicle photos uploaded"
              />
            </div>
          </>
        )}
      </section>

      {/* Checklist */}
      <section className="rounded-lg border border-border bg-card p-4 md:p-6">
        <h3 className="text-lg font-semibold text-center sm:text-left mb-4">
          Compliance checklist
        </h3>
        <ul className="space-y-2">
          {requirements.map((req, i) => {
            const Icon = req.icon;
            return (
              <li
                key={i}
                className={`flex flex-col gap-2 rounded-lg border-l-4 p-3 sm:flex-row sm:items-center sm:justify-between ${
                  req.met
                    ? "border-l-green-500 bg-green-500/5"
                    : "border-l-red-500 bg-red-500/5"
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <Icon
                    className={`h-4 w-4 shrink-0 ${req.met ? "text-green-500" : "text-red-500"}`}
                  />
                  <div className="min-w-0 text-center sm:text-left">
                    <p className="text-sm font-medium leading-snug">{req.label}</p>
                    {req.detail ? (
                      <p className="text-xs text-muted-foreground">{req.detail}</p>
                    ) : null}
                  </div>
                </div>
                {req.met ? (
                  <CheckCircle className="h-5 w-5 text-green-500 mx-auto sm:mx-0 shrink-0" />
                ) : (
                  <XCircle className="h-5 w-5 text-red-500 mx-auto sm:mx-0 shrink-0" />
                )}
              </li>
            );
          })}
        </ul>

        <div className="mt-6 pt-4 border-t border-border flex flex-col items-center gap-3 text-center sm:flex-row sm:justify-between sm:text-left">
          <div>
            <p className="font-semibold">Final result</p>
            <p className="text-sm text-muted-foreground">
              Total: {driverRows.approved + vehicleRows.approved}/
              {driverRows.rows.filter((row) => !row.optional).length + vehicleRequiredCount} approved
              {" · "}
              {driverRows.pending + vehicleRows.pending} in review
              {" · "}
              {driverRows.missing + vehicleRows.missing} missing
            </p>
          </div>
          <Badge
            variant={driver.fleet_job_eligibility === "Ready" ? "success" : "destructive"}
            className="whitespace-normal text-center max-w-full"
          >
            {driver.fleet_job_eligibility === "Ready" ? "Ready for jobs" : driver.fleet_job_eligibility || "Restricted"}
          </Badge>
        </div>
      </section>

      {issues.length > 0 && (
        <section className="rounded-lg border border-red-500/30 bg-card p-4 md:p-6">
          <div className="flex items-center justify-center gap-2 mb-4 sm:justify-start">
            <AlertTriangle className="h-5 w-5 text-red-500 shrink-0" />
            <h3 className="font-semibold">Issues to resolve</h3>
          </div>
          <ul className="space-y-2">
            {issues.map((issue, i) => (
              <li
                key={i}
                className="text-sm text-center sm:text-left py-2 px-3 rounded-md bg-red-500/5"
              >
                {issue}
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
