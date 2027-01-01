"use client";

import { useEffect, useState } from "react";
import { PageHeader } from "@/components/common/page-header";
import { Button } from "@/components/ui/button";
import { formatUkDateTime } from "@/lib/utils/uk-date";

type IncidentRow = {
  id: string;
  bookingReference: string | null;
  driverName: string | null;
  driverCode: string | null;
  vehicleRegistration: string | null;
  severity: string | null;
  incidentReason: string | null;
  timestamp: string | null;
  currentStatus: string | null;
  escalation: boolean;
  resolution: string | null;
  resolvedBy: string | null;
  resolvedAt: string | null;
  status: string | null;
};

type IncidentDetail = {
  incident: Record<string, unknown>;
  auditHistory: Array<{ id: string; action: string | null; created_at: string | null; new_value: unknown }>;
};

export default function EligibilityIncidentsPage() {
  const [rows, setRows] = useState<IncidentRow[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<IncidentDetail | null>(null);
  const [resolution, setResolution] = useState("");
  const [statusFilter, setStatusFilter] = useState("open");

  async function load(nextStatus = statusFilter) {
    setLoading(true);
    setError(null);
    try {
      const response = await fetch(`/api/admin/dispatch/eligibility-incidents?status=${encodeURIComponent(nextStatus)}`);
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || "Failed to load incidents");
      setRows(payload.rows || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load incidents");
      setRows([]);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load(statusFilter);
  }, [statusFilter]);

  async function openIncident(id: string) {
    const response = await fetch(`/api/admin/dispatch/eligibility-incidents/${id}`);
    const payload = await response.json();
    if (!response.ok) {
      setError(payload.error || "Failed to load incident");
      return;
    }
    setSelected(payload);
    setResolution(String(payload.incident?.resolution || ""));
  }

  async function resolveIncident() {
    if (!selected?.incident?.id) return;
    const response = await fetch(`/api/admin/dispatch/eligibility-incidents/${String(selected.incident.id)}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ resolution }),
    });
    const payload = await response.json();
    if (!response.ok) {
      setError(payload.error || "Failed to resolve incident");
      return;
    }
    await openIncident(String(selected.incident.id));
    await load();
  }

  return (
    <div className="space-y-4">
      <PageHeader
        title="Job eligibility incidents"
        subtitle="Dispatch workspace for booking eligibility incidents, escalations and audit history."
      />
      <div className="flex flex-wrap gap-2">
        {["open", "resolved", "all"].map((value) => (
          <Button
            key={value}
            type="button"
            size="sm"
            variant={statusFilter === value ? "default" : "outline"}
            onClick={() => setStatusFilter(value)}
          >
            {value === "all" ? "All" : value === "open" ? "Open" : "Resolved"}
          </Button>
        ))}
      </div>
      {error ? <p className="text-sm text-destructive">{error}</p> : null}
      {loading ? <p className="text-sm text-muted-foreground">Loading incidents…</p> : null}
      {!loading && !error && rows.length === 0 ? (
        <p className="text-sm text-muted-foreground">No job eligibility incidents match the current filter.</p>
      ) : null}
      <div className="space-y-3 md:hidden">
        {rows.map((row) => (
          <button
            key={row.id}
            type="button"
            className="w-full rounded-lg border border-border p-3 text-left"
            onClick={() => void openIncident(row.id)}
          >
            <p className="font-medium">{row.bookingReference || row.id}</p>
            <p className="text-sm">{row.driverName || row.driverCode || "Driver"} · {row.vehicleRegistration || "Vehicle"}</p>
            <p className="text-sm">{row.severity || "review"} · {row.incidentReason || "Unknown"}</p>
            <p className="text-xs text-muted-foreground">
              {row.timestamp ? formatUkDateTime(row.timestamp) : "—"} · {row.currentStatus || "—"} · {row.status || "open"}
              {row.escalation ? " · Escalated" : ""}
            </p>
            <p className="text-xs text-muted-foreground">
              Resolution: {row.resolution || "Open"}
              {row.resolvedBy ? ` · ${row.resolvedBy}` : ""}
              {row.resolvedAt ? ` · ${formatUkDateTime(row.resolvedAt)}` : ""}
            </p>
          </button>
        ))}
      </div>
      <div className="hidden overflow-x-auto rounded-lg border border-border md:block">
        <table className="min-w-full text-sm">
          <thead className="bg-muted/40 text-left">
            <tr>
              <th className="px-3 py-2">Booking</th>
              <th className="px-3 py-2">Driver</th>
              <th className="px-3 py-2">Vehicle</th>
              <th className="px-3 py-2">Severity</th>
              <th className="px-3 py-2">Reason</th>
              <th className="px-3 py-2">Timestamp</th>
              <th className="px-3 py-2">Status</th>
              <th className="px-3 py-2">Escalation</th>
              <th className="px-3 py-2">Resolution</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.id} className="cursor-pointer border-t border-border" onClick={() => void openIncident(row.id)}>
                <td className="px-3 py-2">{row.bookingReference || "—"}</td>
                <td className="px-3 py-2">{row.driverName || row.driverCode || "—"}</td>
                <td className="px-3 py-2">{row.vehicleRegistration || "—"}</td>
                <td className="px-3 py-2">{row.severity || "—"}</td>
                <td className="px-3 py-2">{row.incidentReason || "—"}</td>
                <td className="px-3 py-2">{row.timestamp ? formatUkDateTime(row.timestamp) : "—"}</td>
                <td className="px-3 py-2">{row.currentStatus || "—"}</td>
                <td className="px-3 py-2">{row.escalation ? "Yes" : "No"}</td>
                <td className="px-3 py-2">{row.resolution || "Open"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {selected ? (
        <div className="space-y-3 rounded-lg border border-border p-4">
          <h2 className="text-lg font-semibold">Incident detail</h2>
          <p>Booking: {String(selected.incident.bookingReference || "—")}</p>
          <p>Driver: {String(selected.incident.driverName || selected.incident.driverCode || "—")}</p>
          <p>Vehicle: {String(selected.incident.vehicleRegistration || "—")}</p>
          <p>Severity: {String(selected.incident.severity || "—")}</p>
          <p>Reason: {String(selected.incident.incident_reason || selected.incident.incidentReason || "—")}</p>
          <p>Timestamp: {selected.incident.created_at ? formatUkDateTime(String(selected.incident.created_at)) : "—"}</p>
          <p>Current status: {String(selected.incident.currentStatus || "—")}</p>
          <p>Escalation: {selected.incident.escalated ? "Yes" : "No"}</p>
          <p>Resolution: {String(selected.incident.resolution || "Open")}</p>
          <p>Resolved by: {String(selected.incident.resolved_by_name || selected.incident.resolved_by || "—")}</p>
          <p>Resolved at: {selected.incident.resolved_at ? formatUkDateTime(String(selected.incident.resolved_at)) : "—"}</p>
          <label className="block text-sm">
            Resolution
            <textarea
              className="mt-1 w-full rounded-md border border-border bg-background p-2"
              value={resolution}
              onChange={(event) => setResolution(event.target.value)}
            />
          </label>
          <Button type="button" onClick={() => void resolveIncident()}>
            Resolve incident
          </Button>
          <div>
            <h3 className="font-medium">Audit history</h3>
            <ul className="mt-2 space-y-1 text-sm">
              {selected.auditHistory.map((entry) => (
                <li key={entry.id}>
                  {entry.created_at ? formatUkDateTime(entry.created_at) : "—"} · {entry.action || "event"}
                </li>
              ))}
            </ul>
          </div>
        </div>
      ) : null}
    </div>
  );
}
